#include <algorithm>
#include <atomic>
#include "public.sdk/source/common/memorystream.h"
#include "public.sdk/source/vst/hosting/module.h"
#include "public.sdk/source/vst/hosting/plugprovider.h"
#include "public.sdk/source/vst/hosting/hostclasses.h"
#include "public.sdk/source/vst/utility/stringconvert.h"

#include "pluginterfaces/base/funknownimpl.h"
#include "pluginterfaces/vst/ivstcomponent.h"
#include "pluginterfaces/vst/ivsteditcontroller.h"
#include "pluginterfaces/vst/ivstaudioprocessor.h"
#include "audio-bridge.hpp"
#include "public.sdk/samples/vst-hosting/editorhost/source/platform/iwindow.h"

#if defined(__linux__)
#include "public.sdk/samples/vst-hosting/editorhost/source/platform/linux/irunloopimpl.h"
#include "public.sdk/samples/vst-hosting/editorhost/source/platform/linux/window.h"
#include <X11/Xlib.h>
#include <unistd.h>
#endif
#if defined(_WIN32)
#ifndef WINVER
#define WINVER 0x0600
#endif
#ifndef _WIN32_WINNT
#define _WIN32_WINNT 0x0600
#endif
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include "public.sdk/samples/vst-hosting/editorhost/source/platform/win32/window.h"
#include <thread>
#include <queue>
#endif
#if defined(__APPLE__)
#include "mac/editor-window.hpp"
#include <cerrno>
#include <poll.h>
#include <unistd.h>
#endif
#include <mutex>

#include <cstdlib>
#include <memory>
#include <utility>
#include <cmath>
#include <cstring>
#include <iostream>
#include <iomanip>
#include <limits>
#include <sstream>
#include <string>
#include <vector>

using namespace Steinberg;
using namespace Steinberg::Vst;
using namespace VST3::Hosting;

#if defined(_WIN32)
constexpr UINT kVst3CommandMessage = WM_APP + 0x321;
#endif

class ComponentHandler final
    : public U::Implements<U::Directly<IComponentHandler>>
{
public:
    explicit ComponentHandler(
        ParameterChangeQueue& changes,
        std::atomic<uint64_t>& revision)
        : changes_(changes), revision_(revision) {}

    tresult PLUGIN_API beginEdit(ParamID) override {
        return kResultOk;
    }

    tresult PLUGIN_API performEdit(ParamID id, ParamValue value) override {
        if (std::isfinite(value) && value >= 0.0 && value <= 1.0)
        {
            changes_.add(id, value);
            revision_.fetch_add(1, std::memory_order_relaxed);
        }
        return kResultOk;
    }

    tresult PLUGIN_API endEdit(ParamID) override {
        return kResultOk;
    }

    tresult PLUGIN_API restartComponent(int32) override {
        return kResultOk;
    }

private:
    ParameterChangeQueue& changes_;
    std::atomic<uint64_t>& revision_;
};


class NativeEditorWindowController final
    : public EditorHost::IWindowController,
      public IPlugFrame
{
public:
    explicit NativeEditorWindowController(IPtr<IPlugView> view)
        : view_(std::move(view)) {}

    void onShow(EditorHost::IWindow& window) override
    {
        window_ = &window;
        windowClosed_ = false;
        error_.clear();

        if (!view_)
            return;

        const auto native = window.getNativePlatformWindow();

        if (view_->isPlatformTypeSupported(native.type) != kResultTrue)
        {
            error_ = "Plugin does not support this platform's native editor window.";
            return;
        }

        view_->setFrame(this);

        if (view_->attached(native.ptr, native.type) != kResultTrue)
        {
            error_ = "Could not attach the VST3 editor.";
            view_->setFrame(nullptr);
            return;
        }

        attached_ = true;
    }

    void onClose(EditorHost::IWindow&) override
    {
        closePlugView();
        windowClosed_ = true;
    }

    void onResize(EditorHost::IWindow&, EditorHost::Size size) override
    {
        if (!view_ || !attached_)
            return;

        ViewRect rect {};
        rect.right = size.width;
        rect.bottom = size.height;

        ViewRect current {};
        if (view_->getSize(&current) == kResultTrue &&
            !sameRect(current, rect))
            view_->onSize(&rect);
    }

    EditorHost::Size constrainSize(
        EditorHost::IWindow&, EditorHost::Size requested) override
    {
        if (!view_)
            return requested;

        ViewRect rect {};
        rect.right = requested.width;
        rect.bottom = requested.height;

        if (view_->checkSizeConstraint(&rect) != kResultTrue)
        {
            requested.width = rect.right - rect.left;
            requested.height = rect.bottom - rect.top;
        }

        return requested;
    }

    void onContentScaleFactorChanged(
        EditorHost::IWindow&, float) override {}

    tresult PLUGIN_API resizeView(
        IPlugView* view, ViewRect* newSize) override
    {
        if (!newSize || !view || view != view_.get())
            return kInvalidArgument;

        if (!window_ || !attached_)
            return kInternalError;

        if (resizeGuard_)
            return kResultFalse;

        ViewRect current {};
        if (view_->getSize(&current) != kResultTrue)
            return kInternalError;

        if (sameRect(current, *newSize))
            return kResultTrue;

        resizeGuard_ = true;

        EditorHost::Size size {
            newSize->right - newSize->left,
            newSize->bottom - newSize->top
        };

        window_->resize(size);
        resizeGuard_ = false;

        if (view_->getSize(&current) != kResultTrue)
            return kInternalError;

        if (!sameRect(current, *newSize))
            view_->onSize(newSize);

        return kResultTrue;
    }

    void closePlugView()
    {
        if (view_)
        {
            view_->setFrame(nullptr);

            if (attached_)
                view_->removed();

            view_ = nullptr;
        }

        attached_ = false;
        window_ = nullptr;
    }

    bool isOpen() const { return !windowClosed_; }
    bool isAttached() const { return attached_; }
    const std::string& error() const { return error_; }

private:
    static bool sameRect(const ViewRect& a, const ViewRect& b)
    {
        return a.left == b.left && a.top == b.top &&
               a.right == b.right && a.bottom == b.bottom;
    }

    tresult PLUGIN_API queryInterface(
        const TUID iid, void** object) override
    {
        if (FUnknownPrivate::iidEqual(iid, IPlugFrame::iid) ||
            FUnknownPrivate::iidEqual(iid, FUnknown::iid))
        {
            *object = static_cast<IPlugFrame*>(this);
            addRef();
            return kResultTrue;
        }

        if (window_)
            return window_->queryInterface(iid, object);

        return kNoInterface;
    }

    uint32 PLUGIN_API addRef() override { return 1000; }
    uint32 PLUGIN_API release() override { return 1000; }

    IPtr<IPlugView> view_;
    EditorHost::IWindow* window_ = nullptr;
    bool attached_ = false;
    bool windowClosed_ = false;
    bool resizeGuard_ = false;
    std::string error_;
};

static std::string escapeJson(const std::string& value)
{
    std::ostringstream out;

    for (unsigned char c : value)
    {
        switch (c)
        {
            case '"': out << "\\\""; break;
            case '\\': out << "\\\\"; break;
            case '\n': out << "\\n"; break;
            case '\r': out << "\\r"; break;
            case '\t': out << "\\t"; break;
            default:
                if (c < 0x20) out << '?';
                else out << c;
        }
    }

    return out.str();
}

static bool findParameter(
    IEditController& controller, ParamID id, ParameterInfo& info)
{
    for (int32 i = 0; i < controller.getParameterCount(); ++i)
    {
        if (controller.getParameterInfo(i, info) == kResultOk
            && info.id == id)
            return true;
    }

    return false;
}

static std::string parametersJson(IEditController& controller)
{
    std::ostringstream out;
    out << std::setprecision(9) << "{\"ok\":true,\"parameters\":[";

    bool first = true;

    for (int32 i = 0; i < controller.getParameterCount(); ++i)
    {
        ParameterInfo info {};

        if (controller.getParameterInfo(i, info) != kResultOk)
            continue;

        const double normalized = controller.getParamNormalized(info.id);

        if (!first) out << ',';
        first = false;

        out << "{\"id\":" << info.id
            << ",\"name\":\""
            << escapeJson(StringConvert::convert(info.title, 128))
            << "\",\"unit\":\""
            << escapeJson(StringConvert::convert(info.units, 128))
            << "\",\"stepCount\":" << info.stepCount
            << ",\"normalized\":" << normalized
            << ",\"plain\":"
            << controller.normalizedParamToPlain(info.id, normalized)
            << ",\"flags\":" << info.flags
            << ",\"automatable\":"
            << ((info.flags & ParameterInfo::kCanAutomate) ? "true" : "false")
            << ",\"readOnly\":"
            << ((info.flags & ParameterInfo::kIsReadOnly) ? "true" : "false")
            << '}';
    }

    out << "]}";
    return out.str();
}

static bool parseId(const std::string& text, ParamID& id)
{
    try
    {
        size_t used = 0;
        auto value = std::stoull(text, &used);

        if (used != text.size()
            || value > std::numeric_limits<ParamID>::max())
            return false;

        id = static_cast<ParamID>(value);
        return true;
    }
    catch (...)
    {
        return false;
    }
}

static bool parseValue(const std::string& text, ParamValue& value)
{
    try
    {
        size_t used = 0;
        double parsed = std::stod(text, &used);

        if (used != text.size() || !std::isfinite(parsed)
            || parsed < 0.0 || parsed > 1.0)
            return false;

        value = parsed;
        return true;
    }
    catch (...)
    {
        return false;
    }
}


static const char B64[] =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

static std::string encodeState(const char* data, size_t size)
{
    if (size == 0) return "-";
    std::string out;
    for (size_t i = 0; i < size; i += 3) {
        uint32_t a = static_cast<unsigned char>(data[i]);
        uint32_t b = i + 1 < size ? static_cast<unsigned char>(data[i + 1]) : 0;
        uint32_t c = i + 2 < size ? static_cast<unsigned char>(data[i + 2]) : 0;
        uint32_t v = (a << 16) | (b << 8) | c;
        out += B64[(v >> 18) & 63];
        out += B64[(v >> 12) & 63];
        out += i + 1 < size ? B64[(v >> 6) & 63] : '=';
        out += i + 2 < size ? B64[v & 63] : '=';
    }
    return out;
}

static bool decodeState(const std::string& text, std::vector<char>& out)
{
    out.clear();
    if (text == "-") return true;
    if (text.empty() || text.size() % 4 || text.size() > 90000000)
        return false;

    out.reserve((text.size() / 4) * 3);

    for (size_t i = 0; i < text.size(); i += 4) {
        uint32_t values[4] {};
        int padding = 0;

        for (int j = 0; j < 4; ++j) {
            const char c = text[i + j];
            if (c == '=') {
                if (i + 4 != text.size() || j < 2)
                    return false;
                ++padding;
                values[j] = 0;
            } else {
                if (padding != 0) return false;
                const char* found = std::strchr(B64, c);
                if (!found) return false;
                values[j] = static_cast<uint32_t>(found - B64);
            }
        }

        if (padding > 2 || (padding == 1 && (values[2] & 3)) ||
            (padding == 2 && (values[1] & 15)))
            return false;

        const uint32_t bits = (values[0] << 18) |
                              (values[1] << 12) |
                              (values[2] << 6) |
                              values[3];

        out.push_back(static_cast<char>((bits >> 16) & 255));
        if (padding < 2)
            out.push_back(static_cast<char>((bits >> 8) & 255));
        if (padding == 0)
            out.push_back(static_cast<char>(bits & 255));
    }

    return true;
}

static bool savePluginState(
    IComponent& component, IEditController& controller,
    std::string& componentData, std::string& controllerData)
{
    constexpr size_t MaxStateBytes = 64 * 1024 * 1024;

    MemoryStream componentStream;
    if (component.getState(&componentStream) != kResultTrue)
        componentStream.setSize(0);

    MemoryStream controllerStream;
    if (controller.getState(&controllerStream) != kResultTrue)
        controllerStream.setSize(0);

    const size_t componentSize = static_cast<size_t>(componentStream.getSize());
    const size_t controllerSize = static_cast<size_t>(controllerStream.getSize());
    if (componentSize > MaxStateBytes ||
        controllerSize > MaxStateBytes - componentSize)
        return false;

    componentData = encodeState(
        componentStream.getData(), static_cast<size_t>(componentStream.getSize()));
    controllerData = encodeState(
        controllerStream.getData(), static_cast<size_t>(controllerStream.getSize()));
    return true;
}

static bool loadPluginState(
    IComponent& component, IEditController& controller,
    const std::string& componentData, const std::string& controllerData,
    std::string& error)
{
    std::vector<char> componentBytes, controllerBytes;

    if (!decodeState(componentData, componentBytes)) {
        error = "Component state Base64 decoding failed";
        return false;
    }
    if (!decodeState(controllerData, controllerBytes)) {
        error = "Controller state Base64 decoding failed";
        return false;
    }

    constexpr size_t MaxStateBytes = 64 * 1024 * 1024;
    if (componentBytes.size() > MaxStateBytes ||
        controllerBytes.size() > MaxStateBytes - componentBytes.size()) {
        error = "Plugin state exceeds the 64 MiB limit";
        return false;
    }

    if (!componentBytes.empty()) {
        MemoryStream stream(componentBytes.data(),
                            static_cast<TSize>(componentBytes.size()));

        const tresult result = component.setState(&stream);
        if (result != kResultOk) {
            error = "IComponent::setState returned " +
                    std::to_string(static_cast<int>(result));
            return false;
        }

        const tresult seekResult =
            stream.seek(0, IBStream::kIBSeekSet, nullptr);
        if (seekResult != kResultOk) {
            error = "Component state stream seek returned " +
                    std::to_string(static_cast<int>(seekResult));
            return false;
        }

        const tresult controllerResult =
            controller.setComponentState(&stream);
        // Some VST3 controllers use the SDK default implementation,
        // which returns kNotImplemented. Steinberg also documents that
        // kResultFalse from setComponentState should be ignored.
        // Continue with the controller's own saved state below; the host
        // verifies the final parameter values after restoration.
        if (controllerResult != kResultOk &&
            controllerResult != kResultFalse &&
            controllerResult != kNotImplemented) {
            error = "IEditController::setComponentState returned " +
                    std::to_string(static_cast<int>(controllerResult));
            return false;
        }
    }

    if (!controllerBytes.empty()) {
        MemoryStream stream(controllerBytes.data(),
                            static_cast<TSize>(controllerBytes.size()));
        const tresult result = controller.setState(&stream);
        if (result != kResultOk) {
            error = "IEditController::setState returned " +
                    std::to_string(static_cast<int>(result));
            return false;
        }
    }

    return true;
}


static int runServer(
    const std::string& path,
    double sampleRate,
    Steinberg::Vst::ProcessModes processMode)
{
#if defined(__APPLE__)
    if (!KatzVst3Mac::initialize()) {
        std::cout << "{\"ok\":false,\"error\":\"Could not initialize Cocoa\"}"
                  << std::endl;
        return 1;
    }
#endif

#if defined(__linux__)
    struct DisplayCleanup {
        Display* display = nullptr;
        ~DisplayCleanup() {
            if (display) {
                EditorHost::RunLoop::instance().setDisplay(nullptr);
                XCloseDisplay(display);
            }
        }
    } displayCleanup;

    if (processMode != Steinberg::Vst::kOffline) {
        if (const char* displayName = std::getenv("DISPLAY")) {
            if (*displayName)
                displayCleanup.display = XOpenDisplay(displayName);
        }
    }

    Display* editorDisplay = displayCleanup.display;
    if (editorDisplay)
        EditorHost::RunLoop::instance().setDisplay(editorDisplay);
#endif

    std::string error;
    auto module = Module::create(path, error);
    if (!module) {
        std::cout << "{\"ok\":false,\"error\":\""
                  << escapeJson(error) << "\"}" << std::endl;
        return 1;
    }

    const auto factory = module->getFactory();

#if defined(__linux__)
    factory.setHostContext(&Linux::RunLoopImpl::instance());
#endif

    const auto classes = factory.classInfos();
    auto effect = std::find_if(
        classes.begin(), classes.end(),
        [](const ClassInfo& info) {
            return info.category() == kVstAudioEffectClass;
        });

    if (effect == classes.end()) {
        std::cout << "{\"ok\":false,\"error\":\"No VST3 audio effect class found\"}"
                  << std::endl;
        return 1;
    }

    auto hostApp = owned(new HostApplication());
    PluginContextFactory::instance().setPluginContext(hostApp.get());

    struct ContextReset {
        ~ContextReset() {
            PluginContextFactory::instance().setPluginContext(nullptr);
        }
    } contextReset;

    int result = 0;

    {
        ParameterChangeQueue parameterChanges;
        std::atomic<uint64_t> editorParameterRevision {0};
        ComponentHandler handler(parameterChanges, editorParameterRevision);
        PlugProvider provider(factory, *effect, true);

        IPtr<IComponent> component = owned(provider.getComponent());
        IPtr<IEditController> controller = owned(provider.getController());

        if (!component || !controller) {
            std::cout << "{\"ok\":false,\"error\":\"Plugin component or controller initialization failed\"}"
                      << std::endl;
            return 1;
        }

        if (controller->setComponentHandler(&handler) != kResultOk) {
            std::cout << "{\"ok\":false,\"error\":\"Component handler rejected\"}"
                      << std::endl;
            return 1;
        }

        FUnknownPtr<IAudioProcessor> processor(component.get());
        if (!processor) {
            std::cout << "{\"ok\":false,\"error\":\"Plugin has no audio processor interface\"}"
                      << std::endl;
            controller->setComponentHandler(nullptr);
            return 1;
        }

        std::mutex processorMutex;
        AudioBridge audioBridge(
            component, processor, processorMutex, parameterChanges,
            sampleRate, processMode);

        std::string audioError;
        if (!audioBridge.start(audioError)) {
            std::cout << "{\"ok\":false,\"error\":\""
                      << escapeJson(audioError) << "\"}" << std::endl;
            controller->setComponentHandler(nullptr);
            return 1;
        }

        const bool isInstrument =
            component->getBusCount(
                MediaTypes::kAudio, BusDirections::kInput) == 0;

        std::cout << "{\"ok\":true,\"event\":\"ready\",\"plugin\":\""
                  << escapeJson(effect->name())
                  << "\",\"classId\":\""
                  << escapeJson(effect->ID().toString(false))
                  << "\",\"instrument\":" << (isInstrument ? "true" : "false")
                  << ",\"audio\":true,\"audioPort\":" << audioBridge.port()
                  << ",\"sampleRate\":" << sampleRate
                  << ",\"maxBlock\":" << audioBridge.maxBlock()
                  << ",\"inputBuses\":[";
        const auto reportedInputBusCount =
            component->getBusCount(MediaTypes::kAudio, BusDirections::kInput);
        bool firstInputBus = true;

        for (Steinberg::int32 index = 0;
             index < reportedInputBusCount; ++index) {
            BusInfo bus {};
            if (component->getBusInfo(
                    MediaTypes::kAudio, BusDirections::kInput,
                    index, bus) != kResultOk) {
                continue;
            }

            if (!firstInputBus) std::cout << ',';
            firstInputBus = false;

            const char* busType =
                bus.busType == kMain ? "main" :
                bus.busType == kAux ? "aux" : "unknown";

            std::cout << "{\"index\":" << index
                      << ",\"name\":\""
                      << escapeJson(StringConvert::convert(bus.name, 128))
                      << "\",\"type\":\"" << busType
                      << "\",\"channels\":" << bus.channelCount
                      << ",\"defaultActive\":"
                      << ((bus.flags & BusInfo::kDefaultActive) ? "true" : "false")
                      << '}';
        }

        std::cout << "],\"offline\":"
                  << (processMode == Steinberg::Vst::kOffline ? "true" : "false")
                  << "}" << std::endl;

        bool shouldStop = false;

#if defined(__linux__)
        std::shared_ptr<NativeEditorWindowController> editorController;
        std::shared_ptr<EditorHost::X11Window> editorWindow;
        std::vector<std::shared_ptr<EditorHost::X11Window>> editorWindowLifetime;
        bool editorClosing = false;
        bool editorShuttingDown = false;
#elif defined(__APPLE__)
        std::shared_ptr<NativeEditorWindowController> editorController;
        EditorHost::WindowPtr editorWindow;
        bool editorClosing = false;
#elif defined(_WIN32)
        std::shared_ptr<NativeEditorWindowController> editorController;
        std::shared_ptr<EditorHost::Window> editorWindow;
        bool editorClosing = false;
#endif

        auto stopLoop = [&]() {
#if defined(__linux__)
            EditorHost::RunLoop::instance().stop();
#elif defined(_WIN32)
            PostQuitMessage(0);
#endif
        };

        auto handleCommand = [&](std::string line) {
            if (!line.empty() && line.back() == '\r')
                line.pop_back();

            std::istringstream input(line);
            std::string command;
            input >> command;

            if (command.empty())
                return;

            if (command == "openEditor") {
                std::string extra;
                if (input >> extra) {
                    std::cout << "{\"ok\":false,\"error\":\"Unexpected argument\"}"
                              << std::endl;
                    return;
                }

#if defined(__linux__)
                if (!editorDisplay) {
                    std::cout << "{\"ok\":false,\"error\":\"No X11 display is available\"}"
                              << std::endl;
                    return;
                }

                if (editorWindow && editorController &&
                    editorController->isOpen() && !editorClosing) {
                    std::cout << "{\"ok\":true,\"editorOpen\":true,\"editorAttached\":"
                              << (editorController->isAttached() ? "true" : "false")
                              << "}" << std::endl;
                    return;
                }

                editorWindow.reset();
                editorController.reset();

                IPtr<IPlugView> view =
                    owned(controller->createView(ViewType::kEditor));
                if (!view) {
                    std::cout << "{\"ok\":false,\"error\":\"This plugin does not provide a native editor\"}"
                              << std::endl;
                    return;
                }

                ViewRect viewRect {};
                if (view->getSize(&viewRect) != kResultTrue) {
                    std::cout << "{\"ok\":false,\"error\":\"Could not get plugin editor size\"}"
                              << std::endl;
                    return;
                }

                const auto bounds = EditorHost::ViewRectToRect(viewRect);
                if (bounds.size.width <= 0 || bounds.size.height <= 0) {
                    std::cout << "{\"ok\":false,\"error\":\"Plugin returned an invalid editor size\"}"
                              << std::endl;
                    return;
                }

                auto nextController =
                    std::make_shared<NativeEditorWindowController>(view);

                auto nextWindow = EditorHost::X11Window::make(
                    "KatZ Studio - " + effect->name(),
                    bounds.size,
                    view->canResize() == kResultTrue,
                    nextController,
                    editorDisplay,
                    [&](EditorHost::X11Window*) {
                        if (editorShuttingDown)
                            EditorHost::RunLoop::instance().stop();
                    });

                if (!nextWindow) {
                    std::cout << "{\"ok\":false,\"error\":\"Could not create the X11 editor window\"}"
                              << std::endl;
                    return;
                }

                editorController = std::move(nextController);
                editorWindow = nextWindow;
                editorWindowLifetime.push_back(nextWindow);
                editorClosing = false;

                editorWindow->show();
                XFlush(editorDisplay);

                std::cout << "{\"ok\":true,\"editorOpen\":true,\"editorAttached\":"
                          << (editorController->isAttached() ? "true" : "false")
                          << "}" << std::endl;

#elif defined(__APPLE__)
                if (editorWindow && editorController &&
                    editorController->isOpen() && !editorClosing) {
                    std::cout << "{\"ok\":true,\"editorOpen\":true,\"editorAttached\":"
                              << (editorController->isAttached() ? "true" : "false")
                              << "}" << std::endl;
                    return;
                }

                editorWindow.reset();
                editorController.reset();

                IPtr<IPlugView> view =
                    owned(controller->createView(ViewType::kEditor));
                if (!view) {
                    std::cout << "{\"ok\":false,\"error\":\"This plugin does not provide a native editor\"}"
                              << std::endl;
                    return;
                }

                ViewRect viewRect {};
                if (view->getSize(&viewRect) != kResultTrue) {
                    std::cout << "{\"ok\":false,\"error\":\"Could not get plugin editor size\"}"
                              << std::endl;
                    return;
                }

                const auto bounds = EditorHost::ViewRectToRect(viewRect);
                if (bounds.size.width <= 0 || bounds.size.height <= 0) {
                    std::cout << "{\"ok\":false,\"error\":\"Plugin returned an invalid editor size\"}"
                              << std::endl;
                    return;
                }

                auto nextController =
                    std::make_shared<NativeEditorWindowController>(view);
                auto nextWindow = KatzVst3Mac::createWindow(
                    "KatZ Studio - " + effect->name(),
                    bounds.size,
                    view->canResize() == kResultTrue,
                    nextController);

                if (!nextWindow) {
                    std::cout << "{\"ok\":false,\"error\":\"Could not create the Cocoa editor window\"}"
                              << std::endl;
                    return;
                }

                editorController = std::move(nextController);
                editorWindow = std::move(nextWindow);
                editorClosing = false;
                editorWindow->show();

                std::cout << "{\"ok\":true,\"editorOpen\":true,\"editorAttached\":"
                          << (editorController->isAttached() ? "true" : "false")
                          << "}" << std::endl;
#elif defined(_WIN32)
                if (editorWindow && editorController &&
                    editorController->isOpen() && !editorClosing) {
                    std::cout << "{\"ok\":true,\"editorOpen\":true,\"editorAttached\":"
                              << (editorController->isAttached() ? "true" : "false")
                              << "}" << std::endl;
                    return;
                }

                editorWindow.reset();
                editorController.reset();

                IPtr<IPlugView> view =
                    owned(controller->createView(ViewType::kEditor));
                if (!view) {
                    std::cout << "{\"ok\":false,\"error\":\"This plugin does not provide a native editor\"}"
                              << std::endl;
                    return;
                }

                ViewRect viewRect {};
                if (view->getSize(&viewRect) != kResultTrue) {
                    std::cout << "{\"ok\":false,\"error\":\"Could not get plugin editor size\"}"
                              << std::endl;
                    return;
                }

                const auto bounds = EditorHost::ViewRectToRect(viewRect);
                if (bounds.size.width <= 0 || bounds.size.height <= 0) {
                    std::cout << "{\"ok\":false,\"error\":\"Plugin returned an invalid editor size\"}"
                              << std::endl;
                    return;
                }

                auto nextController =
                    std::make_shared<NativeEditorWindowController>(view);

                auto windowBase = EditorHost::Window::make(
                    "KatZ Studio - " + effect->name(),
                    bounds.size,
                    view->canResize() == kResultTrue,
                    nextController,
                    GetModuleHandleW(nullptr));

                auto nextWindow =
                    std::dynamic_pointer_cast<EditorHost::Window>(windowBase);

                if (!nextWindow) {
                    std::cout << "{\"ok\":false,\"error\":\"Could not create the Win32 editor window\"}"
                              << std::endl;
                    return;
                }

                editorController = std::move(nextController);
                editorWindow = std::move(nextWindow);
                editorClosing = false;
                editorWindow->show();

                std::cout << "{\"ok\":true,\"editorOpen\":true,\"editorAttached\":"
                          << (editorController->isAttached() ? "true" : "false")
                          << "}" << std::endl;
#else
                std::cout << "{\"ok\":false,\"error\":\"Native editor windows are not enabled on this platform yet\"}"
                          << std::endl;
#endif
                return;
            }

            if (command == "closeEditor") {
                std::string extra;
                if (input >> extra) {
                    std::cout << "{\"ok\":false,\"error\":\"Unexpected argument\"}"
                              << std::endl;
                    return;
                }

#if defined(__linux__)
                if (editorWindow && editorController &&
                    editorController->isOpen() && !editorClosing) {
                    editorClosing = true;
                    editorWindow->close();
                    XFlush(editorDisplay);
                }

                std::cout << "{\"ok\":true,\"editorOpen\":false}" << std::endl;

#elif defined(__APPLE__)
                if (editorWindow && editorController &&
                    editorController->isOpen() && !editorClosing) {
                    editorClosing = true;
                    editorWindow->close();
                    editorWindow.reset();
                    editorClosing = false;
                }

                std::cout << "{\"ok\":true,\"editorOpen\":false}" << std::endl;
#elif defined(_WIN32)
                if (editorWindow && editorController &&
                    editorController->isOpen() && !editorClosing) {
                    editorClosing = true;
                    editorWindow->closeImmediately();
                    editorWindow.reset();
                    editorClosing = false;
                }

                std::cout << "{\"ok\":true,\"editorOpen\":false}" << std::endl;
#else
                std::cout << "{\"ok\":false,\"error\":\"Native editor windows are not enabled on this platform yet\"}"
                          << std::endl;
#endif
                return;
            }

            if (command == "editorStatus") {
                std::string extra;
                if (input >> extra) {
                    std::cout << "{\"ok\":false,\"error\":\"Unexpected argument\"}"
                              << std::endl;
                    return;
                }

#if defined(__linux__) || defined(_WIN32) || defined(__APPLE__)
                const bool open = editorController &&
                    editorController->isOpen() && !editorClosing;
                const bool attached = open && editorController->isAttached();
                const std::string editorError =
                    editorController ? editorController->error() : "";

                std::cout << "{\"ok\":true,\"editorOpen\":"
                          << (open ? "true" : "false")
                          << ",\"editorAttached\":"
                          << (attached ? "true" : "false")
                          << ",\"parameterRevision\":"
                          << editorParameterRevision.load(std::memory_order_relaxed)
                          << ",\"error\":\""
                          << escapeJson(editorError) << "\"}"
                          << std::endl;
#else
                std::cout << "{\"ok\":false,\"error\":\"Native editor windows are not enabled on this platform yet\"}"
                          << std::endl;
#endif
                return;
            }

            if (command == "parameters") {
                std::string extra;
                if (input >> extra) {
                    std::cout << "{\"ok\":false,\"error\":\"Unexpected argument\"}"
                              << std::endl;
                    return;
                }

                std::lock_guard<std::mutex> lock(processorMutex);
                std::cout << parametersJson(*controller) << std::endl;
                return;
            }

            if (command == "saveState") {
                std::string extra, componentData, controllerData;
                if (input >> extra) {
                    std::cout << "{\"ok\":false,\"error\":\"Unexpected argument\"}"
                              << std::endl;
                    return;
                }

                bool saved;
                {
                    std::lock_guard<std::mutex> lock(processorMutex);
                    saved = savePluginState(
                        *component, *controller, componentData, controllerData);
                }

                if (saved) {
                    std::cout << "{\"ok\":true,\"component\":\""
                              << componentData << "\",\"controller\":\""
                              << controllerData << "\"}" << std::endl;
                } else {
                    std::cout << "{\"ok\":false,\"error\":\"Plugin state could not be saved\"}"
                              << std::endl;
                }
                return;
            }

            if (command == "loadState") {
                std::string componentData, controllerData, extra;
                if (!(input >> componentData >> controllerData) ||
                    (input >> extra)) {
                    std::cout << "{\"ok\":false,\"error\":\"Expected loadState <component> <controller>\"}"
                              << std::endl;
                    return;
                }

                bool restored;
                std::string restoreError;
                {
                    std::lock_guard<std::mutex> lock(processorMutex);
                    restored = loadPluginState(
                        *component, *controller, componentData, controllerData,
                        restoreError);
                }

                if (restored) {
                    std::cout << "{\"ok\":true}" << std::endl;
                } else {
                    std::cout << "{\"ok\":false,\"error\":\""
                              << restoreError << "\"}" << std::endl;
                }
                return;
            }

            if (command == "get" || command == "set") {
                std::string idText, valueText, extra;
                ParamID id {};

                if (!(input >> idText) || !parseId(idText, id)) {
                    std::cout << "{\"ok\":false,\"error\":\"Invalid parameter ID\"}"
                              << std::endl;
                    return;
                }

                ParamValue value {};
                if (command == "set" &&
                    (!(input >> valueText) || !parseValue(valueText, value))) {
                    std::cout << "{\"ok\":false,\"error\":\"Parameter value must be normalized between 0 and 1\"}"
                              << std::endl;
                    return;
                }

                if (input >> extra) {
                    std::cout << "{\"ok\":false,\"error\":\"Unexpected argument\"}"
                              << std::endl;
                    return;
                }

                std::lock_guard<std::mutex> lock(processorMutex);

                ParameterInfo info {};
                if (!findParameter(*controller, id, info)) {
                    std::cout << "{\"ok\":false,\"error\":\"Unknown parameter ID\"}"
                              << std::endl;
                    return;
                }

                if (command == "set") {
                    if (info.flags & ParameterInfo::kIsReadOnly) {
                        std::cout << "{\"ok\":false,\"error\":\"Parameter is read-only\"}"
                                  << std::endl;
                        return;
                    }

                    if (controller->setParamNormalized(id, value) != kResultOk) {
                        std::cout << "{\"ok\":false,\"error\":\"Plugin rejected parameter update\"}"
                                  << std::endl;
                        return;
                    }

                    parameterChanges.add(id, value);
                }

                const double normalized = controller->getParamNormalized(id);
                std::cout << std::setprecision(9)
                          << "{\"ok\":true,\"id\":" << id
                          << ",\"normalized\":" << normalized
                          << ",\"plain\":"
                          << controller->normalizedParamToPlain(id, normalized)
                          << "}" << std::endl;
                return;
            }

            if (command == "quit") {
                std::cout << "{\"ok\":true,\"event\":\"bye\"}" << std::endl;
                shouldStop = true;
                stopLoop();
                return;
            }

            std::cout << "{\"ok\":false,\"error\":\"Unknown command\"}"
                      << std::endl;
        };

#if defined(__linux__)
        if (editorDisplay) {
            std::string inputBuffer;

            EditorHost::RunLoop::instance().registerFileDescriptor(
                STDIN_FILENO, [&](int fd) {
                    char buffer[4096];
                    const ssize_t count = ::read(fd, buffer, sizeof(buffer));

                    if (count <= 0) {
                        shouldStop = true;
                        EditorHost::RunLoop::instance().unregisterFileDescriptor(fd);
                        EditorHost::RunLoop::instance().stop();
                        return;
                    }

                    inputBuffer.append(buffer, static_cast<size_t>(count));

                    size_t newline;
                    while (!shouldStop &&
                           (newline = inputBuffer.find('\n')) != std::string::npos) {
                        std::string commandLine = inputBuffer.substr(0, newline);
                        inputBuffer.erase(0, newline + 1);
                        handleCommand(std::move(commandLine));
                    }
                });

            EditorHost::RunLoop::instance().start();
            EditorHost::RunLoop::instance().unregisterFileDescriptor(STDIN_FILENO);
        } else {
            std::string fallbackLine;
            while (!shouldStop && std::getline(std::cin, fallbackLine))
                handleCommand(std::move(fallbackLine));
        }

#elif defined(__APPLE__)
        {
            std::string inputBuffer;

            while (!shouldStop) {
                KatzVst3Mac::pumpEvents();

                pollfd descriptor {};
                descriptor.fd = STDIN_FILENO;
                descriptor.events = POLLIN;

                const int ready = ::poll(&descriptor, 1, 10);
                if (ready < 0) {
                    if (errno == EINTR)
                        continue;
                    shouldStop = true;
                    break;
                }

                if (ready == 0)
                    continue;

                if (descriptor.revents & (POLLNVAL | POLLERR)) {
                    shouldStop = true;
                    break;
                }

                if (descriptor.revents & (POLLIN | POLLHUP)) {
                    char buffer[4096];
                    const ssize_t count =
                        ::read(STDIN_FILENO, buffer, sizeof(buffer));

                    if (count <= 0) {
                        shouldStop = true;
                        break;
                    }

                    inputBuffer.append(buffer, static_cast<size_t>(count));

                    size_t newline;
                    while (!shouldStop &&
                           (newline = inputBuffer.find('\n')) != std::string::npos) {
                        std::string commandLine =
                            inputBuffer.substr(0, newline);
                        inputBuffer.erase(0, newline + 1);
                        handleCommand(std::move(commandLine));
                    }
                }
            }

            KatzVst3Mac::pumpEvents();
        }

#elif defined(_WIN32)
        {
            MSG queueInitMessage {};
            PeekMessageW(
                &queueInitMessage, nullptr, WM_USER, WM_USER, PM_NOREMOVE);

            const DWORD uiThreadId = GetCurrentThreadId();
            std::mutex commandQueueMutex;
            std::queue<std::string> commandQueue;
            std::atomic<bool> inputFinished {false};

            std::thread inputThread([&]() {
                std::string commandLine;
                while (std::getline(std::cin, commandLine)) {
                    {
                        std::lock_guard<std::mutex> lock(commandQueueMutex);
                        commandQueue.push(std::move(commandLine));
                    }
                    PostThreadMessageW(uiThreadId, kVst3CommandMessage, 0, 0);
                }

                inputFinished.store(true, std::memory_order_release);
                PostThreadMessageW(uiThreadId, kVst3CommandMessage, 0, 0);
            });

            MSG message {};
            while (!shouldStop) {
                const BOOL messageResult =
                    GetMessageW(&message, nullptr, 0, 0);

                if (messageResult <= 0) {
                    shouldStop = true;
                    break;
                }

                if (message.message == kVst3CommandMessage) {
                    while (!shouldStop) {
                        std::string nextCommand;
                        {
                            std::lock_guard<std::mutex> lock(commandQueueMutex);
                            if (commandQueue.empty())
                                break;
                            nextCommand = std::move(commandQueue.front());
                            commandQueue.pop();
                        }
                        handleCommand(std::move(nextCommand));
                    }

                    if (!shouldStop &&
                        inputFinished.load(std::memory_order_acquire)) {
                        std::lock_guard<std::mutex> lock(commandQueueMutex);
                        if (commandQueue.empty())
                            shouldStop = true;
                    }
                } else {
                    TranslateMessage(&message);
                    DispatchMessageW(&message);
                }
            }

            if (inputThread.joinable()) {
                CancelSynchronousIo(inputThread.native_handle());
                inputThread.join();
            }
        }

#else
        {
            std::string fallbackLine;
            while (!shouldStop && std::getline(std::cin, fallbackLine))
                handleCommand(std::move(fallbackLine));
        }
#endif

#if defined(__linux__)
        if (editorWindow && editorController && editorController->isOpen()) {
            editorShuttingDown = true;
            editorWindow->close();
            XSync(editorDisplay, False);
            EditorHost::RunLoop::instance().start();
        }

        if (editorController)
            editorController->closePlugView();

#elif defined(__APPLE__)
        if (editorWindow && editorController && editorController->isOpen())
            editorWindow->close();

        if (editorController)
            editorController->closePlugView();

#elif defined(_WIN32)
        if (editorWindow && editorController && editorController->isOpen())
            editorWindow->closeImmediately();

        if (editorController)
            editorController->closePlugView();
#endif

        audioBridge.stop();
        controller->setComponentHandler(nullptr);
    }

    return result;
}

static bool parseOfflineSampleRate(const char* text, double& sampleRate)
{
    char* end = nullptr;
    const double parsed = std::strtod(text, &end);

    if (end == text || !end || *end != '\0' ||
        (parsed != 44100.0 && parsed != 48000.0 && parsed != 96000.0))
        return false;

    sampleRate = parsed;
    return true;
}

int main(int argc, char* argv[])
{
    if (argc == 2)
        return runServer(
            argv[1], 48000.0, Steinberg::Vst::kRealtime);

    if (argc == 4 && std::string(argv[2]) == "--offline") {
        double sampleRate = 0.0;
        if (!parseOfflineSampleRate(argv[3], sampleRate)) {
            std::cerr << "Offline sample rate must be 44100, 48000, or 96000.\n";
            return 2;
        }
        return runServer(
            argv[1], sampleRate, Steinberg::Vst::kOffline);
    }

    std::cerr
        << "Usage: katz-vst3-server <plugin.vst3> "
        << "[--offline <44100|48000|96000>]\n";
    return 2;
}
