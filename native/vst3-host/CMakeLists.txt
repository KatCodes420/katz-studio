cmake_minimum_required(VERSION 3.25)

project(katz_vst3_host LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_OBJCXX_STANDARD 17)
set(CMAKE_OBJCXX_STANDARD_REQUIRED ON)

set(VST3_SDK_ROOT "" CACHE PATH "Path to Steinberg VST3 SDK 3.8.1")

if(NOT VST3_SDK_ROOT)
    if(EXISTS "${CMAKE_CURRENT_LIST_DIR}/../../third_party/vst3sdk/CMakeLists.txt")
        get_filename_component(
            VST3_SDK_ROOT
            "${CMAKE_CURRENT_LIST_DIR}/../../third_party/vst3sdk"
            ABSOLUTE
        )
    elseif(EXISTS "$ENV{HOME}/src/vst3sdk/CMakeLists.txt")
        set(VST3_SDK_ROOT "$ENV{HOME}/src/vst3sdk")
    endif()
endif()

if(NOT EXISTS "${VST3_SDK_ROOT}/CMakeLists.txt")
    message(FATAL_ERROR "VST3 SDK not found. Set VST3_SDK_ROOT.")
endif()

if(WIN32)
    set(VST3_PLATFORM_LOADER
        "${VST3_SDK_ROOT}/public.sdk/source/vst/hosting/module_win32.cpp")
elseif(APPLE)
    enable_language(OBJCXX)
    set(VST3_PLATFORM_LOADER
        "${VST3_SDK_ROOT}/public.sdk/source/vst/hosting/module_mac.mm")
    set_source_files_properties(
        "${VST3_PLATFORM_LOADER}"
        PROPERTIES COMPILE_FLAGS "-fobjc-arc"
    )
elseif(UNIX)
    set(VST3_PLATFORM_LOADER
        "${VST3_SDK_ROOT}/public.sdk/source/vst/hosting/module_linux.cpp")
else()
    message(FATAL_ERROR "Unsupported VST3 host platform.")
endif()

set(SMTG_ENABLE_VST3_PLUGIN_EXAMPLES OFF CACHE BOOL "" FORCE)
set(SMTG_ENABLE_VST3_HOSTING_EXAMPLES OFF CACHE BOOL "" FORCE)
set(SMTG_ENABLE_VSTGUI_SUPPORT OFF CACHE BOOL "" FORCE)
set(SMTG_ENABLE_WAYLAND_SUPPORT OFF CACHE BOOL "" FORCE)

add_subdirectory(
    "${VST3_SDK_ROOT}"
    "${CMAKE_CURRENT_BINARY_DIR}/vst3sdk"
    EXCLUDE_FROM_ALL
)

find_package(Threads REQUIRED)

if(UNIX AND NOT APPLE)
    find_package(X11 REQUIRED)
endif()

function(configure_katz_vst3_host target source)
    add_executable(${target}
        "${source}"
        "${VST3_SDK_ROOT}/public.sdk/source/common/memorystream.cpp"
        "${VST3_SDK_ROOT}/public.sdk/source/vst/hosting/plugprovider.cpp"
        "${VST3_PLATFORM_LOADER}"
    )

    target_compile_features(${target} PRIVATE cxx_std_17)

    target_link_libraries(${target} PRIVATE
        sdk_hosting
        Threads::Threads
    )

    if("${target}" STREQUAL "katz-vst3-server" AND UNIX AND NOT APPLE)
        target_sources(${target} PRIVATE
            "${VST3_SDK_ROOT}/public.sdk/samples/vst-hosting/editorhost/source/platform/linux/window.cpp"
            "${CMAKE_CURRENT_LIST_DIR}/src/linux/runloop.cpp"
        )

        target_include_directories(${target} PRIVATE
            "${VST3_SDK_ROOT}"
            ${X11_INCLUDE_DIR}
        )

        target_link_libraries(${target} PRIVATE ${X11_LIBRARIES})
    endif()

    if("${target}" STREQUAL "katz-vst3-server" AND WIN32)
        target_sources(${target} PRIVATE
            "${VST3_SDK_ROOT}/public.sdk/samples/vst-hosting/editorhost/source/platform/win32/window.cpp"
        )
        target_include_directories(${target} PRIVATE "${VST3_SDK_ROOT}")
        target_link_libraries(${target} PRIVATE user32 gdi32 ole32)
    endif()

    if("${target}" STREQUAL "katz-vst3-server" AND APPLE)
        set(MAC_EDITOR_WINDOW
            "${VST3_SDK_ROOT}/public.sdk/samples/vst-hosting/editorhost/source/platform/mac/window.mm"
        )
        set(KATZ_MAC_EDITOR
            "${CMAKE_CURRENT_LIST_DIR}/src/mac/editor-window.mm"
        )

        target_sources(${target} PRIVATE
            "${MAC_EDITOR_WINDOW}"
            "${KATZ_MAC_EDITOR}"
        )

        set_source_files_properties(
            "${MAC_EDITOR_WINDOW}"
            "${KATZ_MAC_EDITOR}"
            PROPERTIES COMPILE_FLAGS "-fobjc-arc"
        )

        target_include_directories(${target} PRIVATE "${VST3_SDK_ROOT}")
        target_link_libraries(${target} PRIVATE "-framework Cocoa")
    endif()

    if(APPLE)
        target_link_libraries(${target} PRIVATE
            "-framework Foundation"
            "-framework CoreFoundation"
        )
    endif()

    if(WIN32)
        target_compile_definitions(${target} PRIVATE NOMINMAX)
        target_link_libraries(${target} PRIVATE ws2_32)
    endif()
endfunction()

configure_katz_vst3_host(katz-vst3-host src/main.cpp)
configure_katz_vst3_host(katz-vst3-server src/server.cpp)
