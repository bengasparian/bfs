#!/bin/sh
# Several pose sheets at once: poses.sh "name|query" ... (tests/pose.py for one). Pictures land in /tmp/bfs_tests/pose_<name>_side.png
for a in "$@"; do python tests/pose.py "${a#*|}" side "${a%%|*}_" & done; wait
