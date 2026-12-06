"""Decode the pinned tracks, then stage the main edit (v2), the social edits (v1) and the synthesized SFX."""

import sys

# Keep bytecode caches out of the trailer source directory.
sys.dont_write_bytecode = True

from decode import SOURCE_V2_WAV, SOURCE_WAV, decode
from edit import stage_edits
from sfx import stage_sfx


if __name__ == "__main__":
    stage_edits(decode(SOURCE_WAV), decode(SOURCE_V2_WAV, "v2"))
    stage_sfx()
