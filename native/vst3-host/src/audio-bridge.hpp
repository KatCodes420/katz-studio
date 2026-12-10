#pragma once

#include <algorithm>
#include <array>
#include <atomic>
#include <cstdint>
#include <cstring>
#include <cmath>
#include <mutex>
#include <limits>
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
#include "pluginterfaces/vst/ivstprocesscontext.h"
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
    static constexpr uint32_t MaxFrames = 4096;
    static constexpr uint32_t RealtimeMaxFrames = 512;
    static constexpr uint32_t MaxEvents = 2048;
    static constexpr uint32_t MaxMidiEvents = 1024;
    static constexpr uint32_t MaxParameterQueues = 2048;
    static constexpr double SampleRate = 48000.0;
    static constexpr size_t TransportHeaderBytes = 60;
    static constexpr uint32_t AudioPacketMagic = 0x33565A4B;
    static constexpr uint32_t AudioPacketVersion = 2;
    static constexpr uint32_t TransportPlaying = 1u << 0;
    static constexpr uint32_t TransportMusicValid = 1u << 1;
    static constexpr uint32_t TransportBarValid = 1u << 2;
    static constexpr uint32_t TransportTempoValid = 1u << 3;
    static constexpr uint32_t TransportTimeSignatureValid = 1u << 4;

    AudioBridge(
        Steinberg::Vst::IComponent* component,
        Steinberg::Vst::IAudioProcessor* processor,
        std::mutex& processorMutex,
        ParameterChangeQueue& parameterChanges,
        double sampleRate = SampleRate,
        Steinberg::Vst::ProcessModes processMode = Steinberg::Vst::kRealtime)
        : component_(component),
          processor_(processor),
          processorMutex_(processorMutex),
          parameterChanges_(parameterChanges),
          sampleRate_(sampleRate),
          processMode_(processMode),
          maxFrames_(processMode == Steinberg::Vst::kOffline
              ? MaxFrames : RealtimeMaxFrames) {}

    ~AudioBridge() { stop(); }

    uint16_t port() const { return port_; }
    uint32_t maxBlock() const { return maxFrames_; }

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
            processMode_,
            kSample32,
            static_cast<Steinberg::int32>(maxFrames_),
            sampleRate_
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

    static uint32_t readUInt32LE(const uint8_t* bytes) {
        return static_cast<uint32_t>(bytes[0]) |
            (static_cast<uint32_t>(bytes[1]) << 8) |
            (static_cast<uint32_t>(bytes[2]) << 16) |
            (static_cast<uint32_t>(bytes[3]) << 24);
    }

    static uint64_t readUInt64LE(const uint8_t* bytes) {
        uint64_t value = 0;
        for (size_t index = 0; index < 8; ++index) {
            value |= static_cast<uint64_t>(bytes[index]) << (index * 8);
        }
        return value;
    }

    static double readDoubleLE(const uint8_t* bytes) {
        const uint64_t bits = readUInt64LE(bytes);
        double value = 0.0;
        std::memcpy(&value, &bits, sizeof(value));
        return value;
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

            std::array<uint8_t, TransportHeaderBytes> packetHeader {};
            if (!readExact(client, packetHeader.data(), packetHeader.size())) {
                disconnectClient(client);
                client = InvalidSocket;
                continue;
            }

            const uint32_t packetMagic = readUInt32LE(packetHeader.data());
            const uint32_t packetVersion = readUInt32LE(packetHeader.data() + 4);
            const uint32_t frames = readUInt32LE(packetHeader.data() + 8);
            const uint32_t eventCount = readUInt32LE(packetHeader.data() + 12);
            const uint32_t transportFlags = readUInt32LE(packetHeader.data() + 16);
            const uint64_t projectTimeSamples = readUInt64LE(packetHeader.data() + 20);
            const double projectTimeMusic = readDoubleLE(packetHeader.data() + 28);
            const double barPositionMusic = readDoubleLE(packetHeader.data() + 36);
            const double tempo = readDoubleLE(packetHeader.data() + 44);
            const uint32_t timeSigNumerator = readUInt32LE(packetHeader.data() + 52);
            const uint32_t timeSigDenominator = readUInt32LE(packetHeader.data() + 56);

            const uint32_t knownTransportFlags =
                TransportPlaying | TransportMusicValid | TransportBarValid |
                TransportTempoValid | TransportTimeSignatureValid;
            const bool validTransport =
                (transportFlags & ~knownTransportFlags) == 0 &&
                (transportFlags & (
                    TransportMusicValid | TransportBarValid |
                    TransportTempoValid | TransportTimeSignatureValid
                )) == (
                    TransportMusicValid | TransportBarValid |
                    TransportTempoValid | TransportTimeSignatureValid
                ) &&
                projectTimeSamples <= static_cast<uint64_t>(
                    std::numeric_limits<Steinberg::int64>::max()
                ) &&
                std::isfinite(projectTimeMusic) && projectTimeMusic >= 0.0 &&
                std::isfinite(barPositionMusic) && barPositionMusic >= 0.0 &&
                barPositionMusic <= projectTimeMusic + 1e-6 &&
                std::isfinite(tempo) && tempo >= 1.0 && tempo <= 1000.0 &&
                timeSigNumerator >= 1 && timeSigNumerator <= 64 &&
                timeSigDenominator >= 1 && timeSigDenominator <= 64 &&
                (timeSigDenominator & (timeSigDenominator - 1)) == 0;

            if (
                packetMagic != AudioPacketMagic ||
                packetVersion != AudioPacketVersion ||
                frames == 0 || frames > maxFrames_ || eventCount > MaxEvents ||
                !validTransport
            ) {
                disconnectClient(client);
                client = InvalidSocket;
                continue;
            }

            std::array<uint8_t, MaxEvents * 16> eventBytes {};
            const size_t eventByteCount = static_cast<size_t>(eventCount) * 16;
            if (!readExact(client, eventBytes.data(), eventByteCount)) {
                disconnectClient(client);
                client = InvalidSocket;
                continue;
            }

            struct ParameterAutomationPoint {
                uint32_t sampleOffset;
                Steinberg::Vst::ParamID id;
                Steinberg::Vst::ParamValue value;
            };
            std::vector<ParameterAutomationPoint> parameterEvents;

            Steinberg::Vst::EventList inputEvents(MaxMidiEvents);
            bool validEvents = true;

            for (uint32_t index = 0; index < eventCount; ++index) {
                const uint8_t* wire = eventBytes.data() + index * 16;
                uint32_t sampleOffset = 0;
                uint32_t payload = 0;
                float value = 0.0f;
                std::memcpy(&sampleOffset, wire, sizeof(sampleOffset));
                std::memcpy(&payload, wire + 8, sizeof(payload));
                std::memcpy(&value, wire + 12, sizeof(value));

                const uint8_t eventType = wire[4];
                const uint8_t channel = wire[5];

                if (sampleOffset >= frames || eventType > 2) {
                    validEvents = false;
                    break;
                }

                if (eventType == 2) {
                    if (!std::isfinite(value) || value < 0.0f || value > 1.0f) {
                        validEvents = false;
                        break;
                    }

                    parameterEvents.push_back({
                        sampleOffset,
                        static_cast<Steinberg::Vst::ParamID>(payload),
                        static_cast<Steinberg::Vst::ParamValue>(value),
                    });
                    continue;
                }

                if (channel > 15 || payload > 127 ||
                    !std::isfinite(value) || value < 0.0f || value > 1.0f) {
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
                    event.noteOn.pitch = static_cast<Steinberg::int16>(payload);
                    event.noteOn.tuning = 0.0f;
                    event.noteOn.velocity = value;
                    event.noteOn.length = 0;
                    event.noteOn.noteId = -1;
                } else {
                    event.type = Steinberg::Vst::Event::kNoteOffEvent;
                    event.noteOff.channel = channel;
                    event.noteOff.pitch = static_cast<Steinberg::int16>(payload);
                    event.noteOff.velocity = value;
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

                struct BlockParameterPoint {
                    Steinberg::Vst::ParamID id;
                    Steinberg::Vst::ParamValue value;
                    Steinberg::int32 sampleOffset;
                };

                std::vector<BlockParameterPoint> blockPoints;
                const auto pendingChanges = parameterChanges_.take();
                blockPoints.reserve(pendingChanges.size() + parameterEvents.size());

                for (const auto& change : pendingChanges) {
                    blockPoints.push_back({change.id, change.value, 0});
                }
                for (const auto& event : parameterEvents) {
                    blockPoints.push_back({
                        event.id,
                        event.value,
                        static_cast<Steinberg::int32>(event.sampleOffset),
                    });
                }

                std::stable_sort(
                    blockPoints.begin(), blockPoints.end(),
                    [](const auto& left, const auto& right) {
                        if (left.id != right.id) return left.id < right.id;
                        return left.sampleOffset < right.sampleOffset;
                    });

                Steinberg::Vst::ParameterChanges blockParameterChanges(MaxParameterQueues);
                for (size_t index = 0; index < blockPoints.size(); ++index) {
                    const auto& change = blockPoints[index];

                    // When a manual edit and automation share an exact offset,
                    // the later automation event takes precedence.
                    if (
                        index + 1 < blockPoints.size() &&
                        blockPoints[index + 1].id == change.id &&
                        blockPoints[index + 1].sampleOffset == change.sampleOffset
                    ) continue;

                    Steinberg::int32 queueIndex = 0;
                    auto* queue = blockParameterChanges.addParameterData(
                        change.id, queueIndex);
                    if (queue) {
                        Steinberg::int32 pointIndex = 0;
                        queue->addPoint(change.sampleOffset, change.value, pointIndex);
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
                data.processMode = processMode_;
                data.symbolicSampleSize = Steinberg::Vst::kSample32;
                data.numSamples = static_cast<Steinberg::int32>(frames);
                data.numInputs = inputBusCount_;
                data.numOutputs = 1;
                data.inputs = inputBusCount_ == 1 ? &inputBus : nullptr;
                data.outputs = &outputBus;

                Steinberg::Vst::ProcessContext processContext {};
                processContext.state =
                    Steinberg::Vst::ProcessContext::kProjectTimeMusicValid |
                    Steinberg::Vst::ProcessContext::kBarPositionValid |
                    Steinberg::Vst::ProcessContext::kTempoValid |
                    Steinberg::Vst::ProcessContext::kTimeSigValid;
                if (transportFlags & TransportPlaying) {
                    processContext.state |=
                        Steinberg::Vst::ProcessContext::kPlaying;
                }
                processContext.sampleRate = sampleRate_;
                processContext.projectTimeSamples =
                    static_cast<Steinberg::int64>(projectTimeSamples);
                processContext.projectTimeMusic = projectTimeMusic;
                processContext.barPositionMusic = barPositionMusic;
                processContext.tempo = tempo;
                processContext.timeSigNumerator =
                    static_cast<Steinberg::int32>(timeSigNumerator);
                processContext.timeSigDenominator =
                    static_cast<Steinberg::int32>(timeSigDenominator);
                data.processContext = &processContext;

                data.inputEvents = &inputEvents;
                data.inputParameterChanges = blockPoints.empty()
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
    double sampleRate_;
    Steinberg::Vst::ProcessModes processMode_;
    uint32_t maxFrames_;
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
