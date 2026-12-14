cmake_minimum_required(VERSION 3.21)

project(BrightdeskDirectWriteDiscovery
    VERSION 0.1.0
    DESCRIPTION "Local Windows system-font discovery for Brightdesk"
    LANGUAGES CXX
)

if(NOT WIN32)
    message(FATAL_ERROR "Brightdesk DirectWrite discovery can only be built on Windows.")
endif()

add_executable(brightdesk-directwrite-discovery
    src/main.cpp
)

target_compile_features(brightdesk-directwrite-discovery PRIVATE cxx_std_17)
target_compile_definitions(brightdesk-directwrite-discovery PRIVATE
    UNICODE
    _UNICODE
)

target_link_libraries(brightdesk-directwrite-discovery PRIVATE
    dwrite
    ole32
)

if(MSVC)
    target_compile_options(brightdesk-directwrite-discovery PRIVATE
        /W4
        /WX
        /permissive-
        /utf-8
    )
else()
    target_compile_options(brightdesk-directwrite-discovery PRIVATE
        -Wall
        -Wextra
        -Wpedantic
        -Werror
    )
endif()

set_target_properties(brightdesk-directwrite-discovery PROPERTIES
    CXX_EXTENSIONS OFF
    RUNTIME_OUTPUT_DIRECTORY "${CMAKE_BINARY_DIR}/bin"
)
