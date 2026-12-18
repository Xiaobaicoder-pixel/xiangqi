/*
  Browser entry for the single-thread Pikafish build.

  Pikafish is free software under the GNU General Public License v3.
  See Copying.txt in the Pikafish source tree.

  The UCI loop reads stdin and the search normally lives on a pthread.
  A Web Worker cannot do either of those: this file runs one command at a
  time on the calling thread and returns the text the engine wrote.
*/

#include <iostream>
#include <sstream>
#include <string>

#include "misc.h"
#include "uci.h"

namespace {

Stockfish::UCIEngine* engine = nullptr;
std::string           captured;

}  // namespace

extern "C" {

int pikafish_initialize() {
    if (engine != nullptr)
        return 0;

    // argv[0] is only used to locate pikafish.nnue next to "/".
    static char  arg0[] = "/pikafish";
    static char* argv[] = {arg0, nullptr};
    engine              = new Stockfish::UCIEngine(Stockfish::CommandLine(1, argv));
    return 0;
}

const char* pikafish_command(const char* line) {
    if (engine == nullptr || line == nullptr)
        return "";

    std::ostringstream buffer;
    std::streambuf*    previous = std::cout.rdbuf(buffer.rdbuf());
    engine->command(line);
    std::cout.rdbuf(previous);
    captured = buffer.str();
    return captured.c_str();
}

}  // extern "C"
