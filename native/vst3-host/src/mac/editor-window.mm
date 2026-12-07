#import <Cocoa/Cocoa.h>
#import <CoreFoundation/CoreFoundation.h>

#include "editor-window.hpp"
#include "public.sdk/samples/vst-hosting/editorhost/source/platform/mac/window.h"

namespace KatzVst3Mac {

bool initialize()
{
    @autoreleasepool {
        NSApplication* app = [NSApplication sharedApplication];
        if (!app)
            return false;

        [app setActivationPolicy:NSApplicationActivationPolicyAccessory];
        [app finishLaunching];
        return true;
    }
}

Steinberg::Vst::EditorHost::WindowPtr createWindow(
    const std::string& title,
    Steinberg::Vst::EditorHost::Size size,
    bool resizable,
    const Steinberg::Vst::EditorHost::WindowControllerPtr& controller)
{
    @autoreleasepool {
        if (!initialize())
            return nullptr;

        return Steinberg::Vst::EditorHost::Window::make(
            title, size, resizable, controller);
    }
}

void pumpEvents()
{
    @autoreleasepool {
        CFRunLoopRunInMode(
            kCFRunLoopDefaultMode, 0.0, true);

        NSEvent* event = nil;
        while ((event = [NSApp nextEventMatchingMask:NSEventMaskAny
                                           untilDate:[NSDate distantPast]
                                              inMode:NSDefaultRunLoopMode
                                             dequeue:YES])) {
            [NSApp sendEvent:event];
        }

        [NSApp updateWindows];
    }
}

}
