CC ?= cc
CFLAGS ?= -std=c11 -O2 -Wall -Wextra -Wpedantic -Werror
LDFLAGS ?=
LDLIBS ?= -Wl,--no-as-needed -l:libfontconfig.so.1 -lm

TARGET := build/brightdesk-fontconfig-discovery
SOURCE := src/main.c

.PHONY: all clean test

all: $(TARGET)

$(TARGET): $(SOURCE) | build
	$(CC) $(CFLAGS) $(LDFLAGS) $(SOURCE) -o $@ $(LDLIBS)

build:
	mkdir -p $@

test: $(TARGET)
	node --test test/collector.test.mjs

clean:
	rm -rf build
