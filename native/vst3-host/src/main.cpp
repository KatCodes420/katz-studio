#include "public.sdk/source/vst/hosting/module.h"
#include "public.sdk/source/vst/hosting/plugprovider.h"
#include "public.sdk/source/vst/hosting/hostclasses.h"
#include "public.sdk/source/vst/utility/stringconvert.h"

#include "pluginterfaces/base/funknown.h"
#include "pluginterfaces/base/funknownimpl.h"
#include "pluginterfaces/vst/ivstcomponent.h"
#include "pluginterfaces/vst/ivsteditcontroller.h"
#include "pluginterfaces/vst/ivstaudioprocessor.h"

#include <algorithm>
#include <cmath>
#include <functional>
#include <iomanip>
#include <iostream>
#include <limits>
#include <mutex>
#include <sstream>
#include <string>
#include <vector>

using namespace Steinberg;
using namespace Steinberg::Vst;
using namespace VST3::Hosting;

static std::string jsonEscape(const std::string& value)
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

struct HandlerEvent
{
    std::string type;
    ParamID id = 0;
    ParamValue value = 0;
    int32 flags = 0;
};

class ComponentHandler final
    : public U::Implements<U::Directly<IComponentHandler>>
{
public:
    tresult PLUGIN_API beginEdit(ParamID id) override
    {
        record({"beginEdit", id});
        return kResultOk;
    }

    tresult PLUGIN_API performEdit(
        ParamID id, ParamValue value) override
    {
        record({"performEdit", id, value});
        return kResultOk;
    }

    tresult PLUGIN_API endEdit(ParamID id) override
    {
        record({"endEdit", id});
        return kResultOk;
    }

    tresult PLUGIN_API restartComponent(int32 flags) override
    {
        record({"restartComponent", 0, 0, flags});
        return kResultOk;
    }

    std::vector<HandlerEvent> snapshot() const
    {
        std::lock_guard<std::mutex> lock(mutex);
        return events;
    }

private:
    void record(const HandlerEvent& event)
    {
        std::lock_guard<std::mutex> lock(mutex);
        events.push_back(event);
    }

    mutable std::mutex mutex;
    std::vector<HandlerEvent> events;
};

static std::string eventsJson(const ComponentHandler& handler)
{
    const auto events = handler.snapshot();
    std::ostringstream out;

    out << '[';

    for (size_t i = 0; i < events.size(); ++i)
    {
        if (i) out << ',';

        out << "{\"type\":\"" << jsonEscape(events[i].type)
            << "\",\"id\":" << events[i].id
            << ",\"value\":" << events[i].value
            << ",\"flags\":" << events[i].flags << '}';
    }

    out << ']';
    return out.str();
}

using PluginAction = std::function<int(
    IComponent&, IEditController&, ComponentHandler&, const ClassInfo&)>;

static int withPlugin(
    const std::string& path, const PluginAction& action)
{
    std::string error;
    auto module = Module::create(path, error);

    if (!module)
    {
        std::cerr << "VST3 load failed: " << error << '\n';
        return 1;
    }

    const auto factory = module->getFactory();
    const auto classes = factory.classInfos();

    auto effect = std::find_if(
        classes.begin(), classes.end(),
        [](const ClassInfo& info) {
            return info.category() == kVstAudioEffectClass;
        });

    if (effect == classes.end())
    {
        std::cerr << "No VST3 audio effect class found\n";
        return 1;
    }

    auto hostApp = owned(new HostApplication());
    PluginContextFactory::instance().setPluginContext(hostApp.get());

    struct ContextReset
    {
        ~ContextReset()
        {
            PluginContextFactory::instance().setPluginContext(nullptr);
        }
    } contextReset;

    int result = 0;

    {
        // Keep the handler alive until the provider has terminated the plugin.
        ComponentHandler handler;
        PlugProvider provider(factory, *effect, true);

        IPtr<IComponent> component =
            owned(provider.getComponent());

        IPtr<IEditController> controller =
            owned(provider.getController());

        if (!component || !controller)
        {
            std::cerr << "Plugin component or controller initialization failed\n";
            result = 1;
        }
        else
        {
            const auto handlerResult =
                controller->setComponentHandler(&handler);

            if (handlerResult != kResultOk)
            {
                std::cerr << "Plugin rejected the component handler\n";
                result = 1;
            }
            else
            {
                result = action(
                    *component, *controller, handler, *effect);
            }
        }
    }

    return result;
}

static int inspect(const std::string& path)
{
    std::string error;
    auto module = Module::create(path, error);

    if (!module)
    {
        std::cerr << "VST3 load failed: " << error << '\n';
        return 1;
    }

    const auto factory = module->getFactory();
    const auto classes = factory.classInfos();

    std::cout << "{\"ok\":true,\"module\":\""
              << jsonEscape(module->getName())
              << "\",\"factoryVendor\":\""
              << jsonEscape(factory.info().vendor())
              << "\",\"classCount\":" << classes.size()
              << ",\"classes\":[";

    for (size_t i = 0; i < classes.size(); ++i)
    {
        const auto& info = classes[i];

        if (i) std::cout << ',';

        std::cout << "{\"name\":\"" << jsonEscape(info.name())
                  << "\",\"vendor\":\"" << jsonEscape(info.vendor())
                  << "\",\"category\":\"" << jsonEscape(info.category())
                  << "\",\"version\":\"" << jsonEscape(info.version())
                  << "\",\"sdkVersion\":\"" << jsonEscape(info.sdkVersion())
                  << "\",\"classId\":\""
                  << jsonEscape(info.ID().toString()) << "\"}";
    }

    std::cout << "]}\n";
    return 0;
}

static int instantiate(const std::string& path)
{
    return withPlugin(path,
        [](IComponent& component,
           IEditController& controller,
           ComponentHandler&,
           const ClassInfo& info)
        {
            auto countChannels = [&](BusDirection direction) {
                int buses = component.getBusCount(
                    MediaTypes::kAudio, direction);
                int channels = 0;

                for (int32 i = 0; i < buses; ++i) {
                    BusInfo bus {};
                    if (component.getBusInfo(
                            MediaTypes::kAudio, direction, i, bus) == kResultOk)
                        channels += bus.channelCount;
                }

                return std::pair<int, int>{buses, channels};
            };

            auto busDetails = [&](BusDirection direction) {
                std::ostringstream out;
                const int count = component.getBusCount(
                    MediaTypes::kAudio, direction);

                out << '[';
                for (int32 i = 0; i < count; ++i) {
                    BusInfo bus {};
                    if (component.getBusInfo(
                            MediaTypes::kAudio, direction, i, bus) != kResultOk)
                        continue;

                    if (out.tellp() > 1) out << ',';

                    const char* type =
                        bus.busType == kMain ? "main" :
                        bus.busType == kAux ? "aux" : "unknown";

                    out << "{\"index\":" << i
                        << ",\"name\":\""
                        << jsonEscape(StringConvert::convert(bus.name, 128))
                        << "\",\"type\":\"" << type
                        << "\",\"channels\":" << bus.channelCount
                        << ",\"flags\":" << bus.flags
                        << ",\"defaultActive\":"
                        << ((bus.flags & BusInfo::kDefaultActive) ? "true" : "false")
                        << '}';
                }
                out << ']';
                return out.str();
            };

            const auto inputs = countChannels(BusDirections::kInput);
            const auto outputs = countChannels(BusDirections::kOutput);

            std::cout << "{\"ok\":true,\"instantiated\":true,"
                      << "\"plugin\":\"" << jsonEscape(info.name()) << "\","
                      << "\"vendor\":\"" << jsonEscape(info.vendor()) << "\","
                      << "\"audioInputs\":{\"buses\":" << inputs.first
                      << ",\"channels\":" << inputs.second << "},"
                      << "\"audioOutputs\":{\"buses\":" << outputs.first
                      << ",\"channels\":" << outputs.second << "},"
                      << "\"inputBusInfo\":" << busDetails(BusDirections::kInput) << ','
                      << "\"outputBusInfo\":" << busDetails(BusDirections::kOutput) << ','
                      << "\"parameters\":" << controller.getParameterCount()
                      << "}\n";

            return 0;
        });
}

static int listParameters(const std::string& path)
{
    return withPlugin(path,
        [](IComponent&,
           IEditController& controller,
           ComponentHandler&,
           const ClassInfo&)
        {
            const int count = controller.getParameterCount();

            std::cout << "{\"ok\":true,\"parameters\":[";

            bool first = true;

            for (int32 i = 0; i < count; ++i)
            {
                ParameterInfo info {};

                if (controller.getParameterInfo(i, info) != kResultOk)
                    continue;

                const double normalized =
                    controller.getParamNormalized(info.id);

                const double plain =
                    controller.normalizedParamToPlain(info.id, normalized);

                if (!first) std::cout << ',';
                first = false;

                std::cout << std::setprecision(9)
                    << "{\"id\":" << info.id
                    << ",\"name\":\""
                    << jsonEscape(StringConvert::convert(info.title, 128))
                    << "\",\"shortName\":\""
                    << jsonEscape(StringConvert::convert(info.shortTitle, 128))
                    << "\",\"unit\":\""
                    << jsonEscape(StringConvert::convert(info.units, 128))
                    << "\",\"stepCount\":" << info.stepCount
                    << ",\"defaultNormalized\":"
                    << info.defaultNormalizedValue
                    << ",\"normalized\":" << normalized
                    << ",\"plain\":" << plain
                    << ",\"flags\":" << info.flags
                    << ",\"automatable\":"
                    << ((info.flags & ParameterInfo::kCanAutomate) ? "true" : "false")
                    << ",\"readOnly\":"
                    << ((info.flags & ParameterInfo::kIsReadOnly) ? "true" : "false")
                    << '}';
            }

            std::cout << "]}\n";
            return 0;
        });
}

static int setParameter(
    const std::string& path, ParamID id, ParamValue value)
{
    return withPlugin(path,
        [id, value](
            IComponent&,
            IEditController& controller,
            ComponentHandler& handler,
            const ClassInfo&)
        {
            ParameterInfo info {};
            bool found = false;

            for (int32 i = 0; i < controller.getParameterCount(); ++i)
            {
                if (controller.getParameterInfo(i, info) == kResultOk
                    && info.id == id)
                {
                    found = true;
                    break;
                }
            }

            if (!found)
            {
                std::cerr << "Unknown parameter ID: " << id << '\n';
                return 1;
            }

            if (info.flags & ParameterInfo::kIsReadOnly)
            {
                std::cerr << "Parameter is read-only\n";
                return 1;
            }

            FUnknownPtr<IEditControllerHostEditing> hostEditing(&controller);
            bool editStarted = false;

            if (hostEditing)
                editStarted =
                    hostEditing->beginEditFromHost(id) == kResultOk;

            const tresult status =
                controller.setParamNormalized(id, value);

            if (editStarted)
                hostEditing->endEditFromHost(id);

            if (status != kResultOk)
            {
                std::cerr << "Plugin rejected parameter update\n";
                return 1;
            }

            const double actual =
                controller.getParamNormalized(id);

            std::cout << std::setprecision(9)
                      << "{\"ok\":true,\"parameterId\":" << id
                      << ",\"normalized\":" << actual
                      << ",\"plain\":"
                      << controller.normalizedParamToPlain(id, actual)
                      << ",\"handlerEvents\":" << eventsJson(handler)
                      << "}\n";

            return 0;
        });
}

static bool parseParamID(const char* text, ParamID& id)
{
    try
    {
        size_t used = 0;
        const auto value = std::stoul(text, &used, 10);

        if (used != std::string(text).size()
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

static bool parseNormalized(const char* text, ParamValue& value)
{
    try
    {
        size_t used = 0;
        const double parsed = std::stod(text, &used);

        if (used != std::string(text).size()
            || !std::isfinite(parsed)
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

int main(int argc, char* argv[])
{
    if (argc < 3)
    {
        std::cerr
            << "Usage:\n"
            << "  katz-vst3-host inspect <plugin.vst3>\n"
            << "  katz-vst3-host instantiate <plugin.vst3>\n"
            << "  katz-vst3-host parameters <plugin.vst3>\n"
            << "  katz-vst3-host set-parameter <plugin.vst3> <id> <normalized>\n";
        return 2;
    }

    const std::string command = argv[1];
    const std::string path = argv[2];

    if (command == "inspect" && argc == 3)
        return inspect(path);

    if (command == "instantiate" && argc == 3)
        return instantiate(path);

    if (command == "parameters" && argc == 3)
        return listParameters(path);

    if (command == "set-parameter" && argc == 5)
    {
        ParamID id {};
        ParamValue value {};

        if (!parseParamID(argv[3], id)
            || !parseNormalized(argv[4], value))
        {
            std::cerr << "Invalid parameter ID or normalized value (0.0–1.0)\n";
            return 2;
        }

        return setParameter(path, id, value);
    }

    std::cerr << "Invalid command or arguments\n";
    return 2;
}
