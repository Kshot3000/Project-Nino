# bash bake_home.sh <samples> <room> ...
B="$LOCALAPPDATA/Programs/Blender Foundation/blender-5.3.1-windows-x64/blender.exe"
n=$1; shift
for k in "$@"; do
"$B" -b --factory-startup --python build_home.py -- bake $k $n 2>&1 | grep --line-buffered -E "BAKE|Error|line [0-9]+"
"$B" -b out/home/$k.blend --python finish_room.py -- $k 2>&1 | grep --line-buffered -E "RESULT|Error|line [0-9]+"
done
