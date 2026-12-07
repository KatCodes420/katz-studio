#pragma once

#include <memory>
#include <string>

#include "public.sdk/samples/vst-hosting/editorhost/source/platform/iwindow.h"

namespace KatzVst3Mac {

bool initialize();

Steinberg::Vst::EditorHost::WindowPtr createWindow(
    const std::string& title,
    Steinberg::Vst::EditorHost::Size size,
    bool resizable,
    const Steinberg::Vst::EditorHost::WindowControllerPtr& controller);

void pumpEvents();

}
