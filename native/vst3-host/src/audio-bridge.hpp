#pragma once

#include <algorithm>
#include <array>
#include <atomic>
#include <cstdint>
#include <cstring>
#include <cmath>
#include <mutex>
#include <string>
#include <thread>
#include <utility>

#ifdef _WIN32
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <winsock2.h>
#include <ws2tcpip.h>
using SocketHandle = SOCKET;
using SocketLength = int;
static constexpr SocketHandle InvalidSocket = INVALID_SOCKET;
#else
#include <arpa/inet.h>
#include <cerrno>
#include <netinet/in.h>
#include <sys/select.h>
#include <sys/socket.h>
#include <unistd.h>
using SocketHandle = int;
using SocketLength = socklen_t;
static constexpr SocketHandle InvalidSocket = -1;
#endif

#include "pluginterfaces/vst/ivstcomponent.h"
#include "pluginterfaces/vst/ivstaudioprocessor.h"
#include "public.sdk/source/vst/hosting/eventlist.h"
#include "public.sdk/source/vst/hosting/parameterchanges.h"
#include <vector>

class ParameterChangeQueue {
public:
    struct Change {
        Steinberg::Vst::ParamID id;
        Steinberg::Vst::ParamValue value;
    };

    void add(Steinberg::Vst::ParamID id, Steinberg::Vst::ParamValue value) {
        std::lock_guard<std::mutex> lock(mutex_);
        for (auto& change : changes_) {
            if (change.id == id) {
                change.value = value;
                return;
            }
        }
        if (changes_.size() < 1024)
            changes_.push_back({id, value});
    }

    std::vector<Change> take() {
        std::lock_guard<std::mutex> lock(mutex_);
        std::vector<Change> result;
        result.swap(changes_);
        return result;
    }

private:
    std::mutex mutex_;
    std::vector<Change> changes_;
};

class AudioBridge {
public:
    static constexpr uint32_t MaxFrames = 512;
    static constexpr double SampleRate = 48000.0;

    AudioBridge(
        Steinberg::Vst::IComponent* component,
        Steinberg::Vst::IAudioProcessor* processor,
        std::mutex& processorMutex,
        ParameterChangeQueue& parameterChanges)
        : component_(component),
          processor_(processor),
          processorMutex_(processorMutex),
          parameterChanges_(parameterChanges) {}

    ~AudioBridge() { stop(); }

    uint16_t port() const { return port_; }

    bool start(std::string& error) {
        using namespace Steinberg;
        using namespace Steinberg::Vst;

        if (!component_ || !processor_) {
            error = "VST3 audio processor is unavailable.";
            return false;
        }

        inputBusCount_ = component_->getBusCount(
            MediaTypes::kAudio, BusDirections::kInput);
        const Steinberg::int32 outputBusCount = component_->getBusCount(
            MediaTypes::kAudio, BusDirections::kOutput);

        if (inputBusCount_ < 0 || inputBusCount_ > 1 || outputBusCount != 1) {
            error = "This host supports zero or one input bus and one output bus.";
            return false;
        }

        if (processor_->canProcessSampleSize(kSample32) != kResultTrue) {
            error = "Plugin does not support 32-bit audio processing.";
            return false;
        }

        SpeakerArrangement inputArrangement = SpeakerArr::kStereo;
        SpeakerArrangement outputArrangement = SpeakerArr::kStereo;

        const auto arrangementResult = inputBusCount_ == 1
            ? processor_->setBusArrangements(
                &inputArrangement, 1, &outputArrangement, 1)
            : processor_->setBusArrangements(
                nullptr, 0, &outputArrangement, 1);

        if (arrangementResult != kResultTrue && arrangementResult != kResultOk) {
            error = "Plugin does not support stereo input and output.";
            return false;
        }

        if ((inputBusCount_ == 1 &&
             component_->activateBus(
                 MediaTypes::kAudio, BusDirections::kInput, 0, true) != kResultOk) ||
            component_->activateBus(
                MediaTypes::kAudio, BusDirections::kOutput, 0, true) != kResultOk) {
            error = "Could not activate the plugin audio buses.";
            return false;
        }

        ProcessSetup setup {
            kRealtime,
            kSample32,
            static_cast<Steinberg::int32>(MaxFrames),
            SampleRate
        };

        if (processor_->setupProcessing(setup) != kResultOk) {
            error = "Plugin rejected the audio processing configuration.";
            return false;
        }

        if (component_->setActive(true) != kResultOk) {
            error = "Could not activate the VST3 component.";
            return false;
        }
        active_ = true;

        if (processor_->setProcessing(true) != kResultOk) {
            error = "Could not start VST3 audio processing.";
            stop();
            return false;
        }
        processing_ = true;

#ifdef _WIN32
        WSADATA winsockData {};
        if (WSAStartup(MAKEWORD(2, 2), &winsockData) != 0) {
            error = "Could not initialize Windows socket support.";
            stop();
            return false;
        }
        winsockStarted_ = true;
#endif

#ifdef _WIN32
        listenFd_ = ::socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
#else
        listenFd_ = ::socket(AF_INET, SOCK_STREAM, 0);
#endif
        if (listenFd_ == InvalidSocket) {
            error = "Could not create the VST3 audio connection.";
            stop();
            return false;
        }

        sockaddr_in address {};
        address.sin_family = AF_INET;
        address.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
        address.sin_port = 0;

        if (::bind(
                listenFd_,
                reinterpret_cast<sockaddr*>(&address),
                static_cast<SocketLength>(sizeof(address))) != 0 ||
            ::listen(listenFd_, 1) != 0) {
            error = "Could not open the VST3 localhost audio connection.";
            stop();
            return false;
        }

        SocketLength addressLength = static_cast<SocketLength>(sizeof(address));
        if (::getsockname(
                listenFd_,
                reinterpret_cast<sockaddr*>(&address),
                &addressLength) != 0) {
            error = "Could not determine the VST3 audio port.";
            stop();
            return false;
        }

        port_ = ntohs(address.sin_port);
        if (port_ == 0) {
            error = "The VST3 audio connection did not receive a valid port.";
            stop();
            return false;
        }

        running_.store(true);
        audioThread_ = std::thread(&AudioBridge::run, this);
        return true;
    }

    void stop() {
        running_.store(false);

        if (listenFd_ != InvalidSocket) shutdownSocket(listenFd_);

        const SocketHandle client = clientFd_.load();
        if (client != InvalidSocket) shutdownSocket(client);

        if (audioThread_.joinable()) audioThread_.join();

        if (listenFd_ != InvalidSocket) {
            closeSocket(listenFd_);
            listenFd_ = InvalidSocket;
        }

        const SocketHandle remainingClient = clientFd_.exchange(InvalidSocket);
        if (remainingClient != InvalidSocket) closeSocket(remainingClient);

#ifdef _WIN32
        if (winsockStarted_) {
            WSACleanup();
            winsockStarted_ = false;
        }
#endif

        port_ = 0;

        std::lock_guard<std::mutex> lock(processorMutex_);
        if (processing_) {
            processor_->setProcessing(false);
            processing_ = false;
        }
        if (active_) {
            component_->setActive(false);
            active_ = false;
        }
    }

private:
    static void closeSocket(SocketHandle socket) {
#ifdef _WIN32
        closesocket(socket);
#else
        ::close(socket);
#endif
    }

    static void shutdownSocket(SocketHandle socket) {
#ifdef _WIN32
        ::shutdown(socket, SD_BOTH);
#else
        ::shutdown(socket, SHUT_RDWR);
#endif
    }

    static bool interruptedSocketCall() {
#ifdef _WIN32
        return WSAGetLastError() == WSAEINTR;
#else
        return errno == EINTR;
#endif
    }

    static bool readExact(SocketHandle socket, void* destination, size_t size) {
        auto* bytes = static_cast<char*>(destination);
        size_t received = 0;

        while (received < size) {
            const auto count = ::recv(
                socket,
                bytes + received,
                static_cast<int>(size - received),
                0);

            if (count < 0 && interruptedSocketCall()) continue;
            if (count <= 0) return false;
            received += static_cast<size_t>(count);
        }
        return true;
    }

    static bool writeExact(SocketHandle socket, const void* source, size_t size) {
        const auto* bytes = static_cast<const char*>(source);
        size_t sent = 0;

        while (sent < size) {
#ifdef _WIN32
            constexpr int flags = 0;
#else
#ifdef MSG_NOSIGNAL
            constexpr int flags = MSG_NOSIGNAL;
#else
            constexpr int flags = 0;
#endif
#endif
            const auto count = ::send(
                socket,
                bytes + sent,
                static_cast<int>(size - sent),
                flags);

            if (count < 0 && interruptedSocketCall()) continue;
            if (count <= 0) return false;
            sent += static_cast<size_t>(count);
        }
        return true;
    }

    void disconnectClient(SocketHandle socket) {
        const SocketHandle current = clientFd_.exchange(InvalidSocket);
        if (current == socket) {
            shutdownSocket(socket);
            closeSocket(socket);
        }
    }

    void run() {
        SocketHandle client = InvalidSocket;

        while (running_.load()) {
            const SocketHandle watched = client == InvalidSocket
                ? listenFd_
                : client;

            fd_set readable;
            FD_ZERO(&readable);
            FD_SET(watched, &readable);

            timeval timeout {};
            timeout.tv_sec = 0;
            timeout.tv_usec = 100000;

#ifdef _WIN32
            const int ready = ::select(0, &readable, nullptr, nullptr, &timeout);
#else
            const int ready = ::select(
                watched + 1, &readable, nullptr, nullptr, &timeout);
#endif

            if (!running_.load()) break;
            if (ready < 0) {
                if (interruptedSocketCall()) continue;
                break;
            }
            if (ready == 0 || !FD_ISSET(watched, &readable)) continue;

            if (client == InvalidSocket) {
                sockaddr_in peer {};
                SocketLength peerLength = static_cast<SocketLength>(sizeof(peer));
                client = ::accept(
                    listenFd_,
                    reinterpret_cast<sockaddr*>(&peer),
                    &peerLength);

                if (client == InvalidSocket) {
                    if (interruptedSocketCall()) continue;
                    continue;
                }

#if defined(SO_NOSIGPIPE)
                int noSignal = 1;
                ::setsockopt(
                    client, SOL_SOCKET, SO_NOSIGPIPE,
                    reinterpret_cast<const char*>(&noSignal),
                    static_cast<SocketLength>(sizeof(noSignal)));
#endif
                clientFd_.store(client);
                continue;
            }

            uint32_t frames = 0;
            uint32_t eventCount = 0;
            if (!readExact(client, &frames, sizeof(frames)) ||
                !readExact(client, &eventCount, sizeof(eventCount)) ||
                frames == 0 || frames > MaxFrames || eventCount > 128) {
                disconnectClient(client);
                client = InvalidSocket;
                continue;
            }

            std::array<uint8_t, 128 * 12> eventBytes {};
            const size_t eventByteCount = static_cast<size_t>(eventCount) * 12;
            if (!readExact(client, eventBytes.data(), eventByteCount)) {
                disconnectClient(client);
                client = InvalidSocket;
                continue;
            }

            Steinberg::Vst::EventList inputEvents(128);
            bool validEvents = true;

            for (uint32_t index = 0; index < eventCount; ++index) {
                const uint8_t* wire = eventBytes.data() + index * 12;
                uint32_t sampleOffset = 0;
                float velocity = 0.0f;
                std::memcpy(&sampleOffset, wire, sizeof(sampleOffset));
                std::memcpy(&velocity, wire + 8, sizeof(velocity));

                const uint8_t eventType = wire[4];
                const uint8_t channel = wire[5];
                const uint8_t pitch = wire[6];

                if (sampleOffset >= frames || eventType > 1 ||
                    channel > 15 || pitch > 127 ||
                    !std::isfinite(velocity) || velocity < 0.0f ||
                    velocity > 1.0f) {
                    validEvents = false;
                    break;
                }

                Steinberg::Vst::Event event {};
                event.busIndex = 0;
                event.sampleOffset = static_cast<Steinberg::int32>(sampleOffset);
                event.ppqPosition = 0.0;
                event.flags = 0;

                if (eventType == 1) {
                    event.type = Steinberg::Vst::Event::kNoteOnEvent;
                    event.noteOn.channel = channel;
                    event.noteOn.pitch = pitch;
                    event.noteOn.tuning = 0.0f;
                    event.noteOn.velocity = velocity;
                    event.noteOn.length = 0;
                    event.noteOn.noteId = -1;
                } else {
                    event.type = Steinberg::Vst::Event::kNoteOffEvent;
                    event.noteOff.channel = channel;
                    event.noteOff.pitch = pitch;
                    event.noteOff.velocity = velocity;
                    event.noteOff.noteId = -1;
                    event.noteOff.tuning = 0.0f;
                }

                if (inputEvents.addEvent(event) != Steinberg::kResultOk) {
                    validEvents = false;
                    break;
                }
            }

            if (!validEvents) {
                disconnectClient(client);
                client = InvalidSocket;
                continue;
            }

            std::array<float, MaxFrames> inputLeft {};
            std::array<float, MaxFrames> inputRight {};
            std::array<float, MaxFrames> outputLeft {};
            std::array<float, MaxFrames> outputRight {};

            const size_t channelBytes = sizeof(float) * frames;
            if (!readExact(client, inputLeft.data(), channelBytes) ||
                !readExact(client, inputRight.data(), channelBytes)) {
                disconnectClient(client);
                client = InvalidSocket;
                continue;
            }

            if (inputBusCount_ == 1) {
                std::copy_n(inputLeft.data(), frames, outputLeft.data());
                std::copy_n(inputRight.data(), frames, outputRight.data());
            }

            {
                std::lock_guard<std::mutex> lock(processorMutex_);

                Steinberg::Vst::ParameterChanges blockParameterChanges(1024);
                const auto pendingChanges = parameterChanges_.take();
                for (const auto& change : pendingChanges) {
                    Steinberg::int32 queueIndex = 0;
                    auto* queue = blockParameterChanges.addParameterData(
                        change.id, queueIndex);
                    if (queue) {
                        Steinberg::int32 pointIndex = 0;
                        queue->addPoint(0, change.value, pointIndex);
                    }
                }

                float* inputChannels[2] = {
                    inputLeft.data(), inputRight.data()
                };
                float* outputChannels[2] = {
                    outputLeft.data(), outputRight.data()
                };

                Steinberg::Vst::AudioBusBuffers inputBus {};
                inputBus.numChannels = 2;
                inputBus.channelBuffers32 = inputChannels;

                Steinberg::Vst::AudioBusBuffers outputBus {};
                outputBus.numChannels = 2;
                outputBus.channelBuffers32 = outputChannels;

                Steinberg::Vst::ProcessData data {};
                data.processMode = Steinberg::Vst::kRealtime;
                data.symbolicSampleSize = Steinberg::Vst::kSample32;
                data.numSamples = static_cast<Steinberg::int32>(frames);
                data.numInputs = inputBusCount_;
                data.numOutputs = 1;
                data.inputs = inputBusCount_ == 1 ? &inputBus : nullptr;
                data.outputs = &outputBus;
                data.inputEvents = &inputEvents;
                data.inputParameterChanges = pendingChanges.empty()
                    ? nullptr : &blockParameterChanges;

                const auto processResult = processor_->process(data);
                if (processResult != Steinberg::kResultOk) {
                    std::fill_n(outputLeft.data(), frames, 0.0f);
                    std::fill_n(outputRight.data(), frames, 0.0f);
                    if (inputBusCount_ == 1) {
                        std::copy_n(inputLeft.data(), frames, outputLeft.data());
                        std::copy_n(inputRight.data(), frames, outputRight.data());
                    }
                } else if (inputBusCount_ == 0) {
                    // Preserve drums and other tracks while the instrument
                    // generates its own stereo output.
                    for (uint32_t i = 0; i < frames; ++i) {
                        outputLeft[i] += inputLeft[i];
                        outputRight[i] += inputRight[i];
                    }
                }
            }

            if (!writeExact(client, outputLeft.data(), channelBytes) ||
                !writeExact(client, outputRight.data(), channelBytes)) {
                disconnectClient(client);
                client = InvalidSocket;
            }
        }

        if (client != InvalidSocket) disconnectClient(client);
    }

    Steinberg::Vst::IComponent* component_;
    Steinberg::Vst::IAudioProcessor* processor_;
    std::mutex& processorMutex_;
    ParameterChangeQueue& parameterChanges_;
    Steinberg::int32 inputBusCount_ = 0;
    SocketHandle listenFd_ = InvalidSocket;
    std::atomic<SocketHandle> clientFd_ {InvalidSocket};
    std::atomic<bool> running_ {false};
    std::thread audioThread_;
    uint16_t port_ = 0;
    bool active_ = false;
    bool processing_ = false;
#ifdef _WIN32
    bool winsockStarted_ = false;
#endif
};
