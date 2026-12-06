#!/usr/bin/env bash
# 把新版 record_demo.js 录下的片段拼成 book-corpus/demo.mp4。
# 仅在等待模型较长时剪掉中间等待并压上实测耗时字幕，其余全原速真录。
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
BUILD="$HERE/.build"
CLIPS="$BUILD/clips"
SEG="$BUILD/seg"
OUT="$HERE/.."
FONT="$(fc-match -f '%{file}' 'Noto Serif CJK SC:style=Bold')"

if [ ! -f "$BUILD/marks.json" ]; then
  echo "没有录屏痕迹（$BUILD/marks.json），先录一遍"
  /home/shike/.local/share/nodejs/node-v24.22.1-linux-x64/bin/node "$HERE/record_demo.js"
fi

rm -rf "$SEG"; mkdir -p "$SEG"

read -r EXP_AT EXP_DONE EXP_WALL BROWSE_WALL SEND ANSWER SEARCH_S ANSWER_S ASK_WALL <<<"$(python3 - "$BUILD/marks.json" <<'PY'
import json, sys
m = json.load(open(sys.argv[1]))
b, a = m['browse'], m['ask']
print(
    b.get('explainAt', 0), b.get('explainDoneAt', 0), b.get('explainWall', 0), b['wall'],
    a['sendAt'], a['answerAt'], a.get('searchSec') or '0', a.get('answerSec') or '0', a['wall']
)
PY
)"

enc () { # enc <in> <out> <ss> <t|-> [extra vf]
  local src="$1" dst="$2" ss="$3" t="$4" extra="${5:-}"
  local vf="scale=1920:1080:flags=lanczos,fps=30,format=yuv420p"
  [ -n "$extra" ] && vf="$vf,$extra"
  if [ "$t" = "-" ]; then
    ffmpeg -v error -y -ss "$ss" -i "$src" -vf "$vf" -c:v libx264 -preset medium -crf 21 -an "$dst"
  else
    ffmpeg -v error -y -ss "$ss" -t "$t" -i "$src" -vf "$vf" -c:v libx264 -preset medium -crf 21 -an "$dst"
  fi
}

echo "— 编码片头与统一入口"
enc "$CLIPS/card-title.webm" "$SEG/01.mp4" 0.30 4.00 "fade=t=in:st=0:d=0.5"
enc "$CLIPS/home.webm"       "$SEG/02.mp4" 0.30 -

echo "— 编码朱批书案伴读工作台 (explainWall=${EXP_WALL}s)"
if python3 -c "import sys; sys.exit(0 if float('$EXP_WALL') > 9.0 else 1)"; then
  EXP_CUT_END=$(python3 -c "print(round(float('$EXP_AT') + 3.2, 2))")
  EXP_RESUME=$(python3 -c "print(round(float('$EXP_DONE') - 1.5, 2))")
  python3 -c "open('$BUILD/skip_exp.txt','w').write('已快进 · 划词流式生成实测 %.1f 秒' % float('$EXP_WALL'))"
  enc "$CLIPS/browse.webm" "$SEG/03a.mp4" 0.30 "$EXP_CUT_END" \
    "drawtext=fontfile=$FONT:textfile=$BUILD/skip_exp.txt:fontcolor=0xA8442F:fontsize=28:box=1:boxcolor=0xF3F0E7@0.94:boxborderw=14:x=(w-text_w)/2:y=h-120:enable='gte(t,max(0,$EXP_AT+0.5))'"
  enc "$CLIPS/browse.webm" "$SEG/03b.mp4" "$EXP_RESUME" -
else
  enc "$CLIPS/browse.webm" "$SEG/03.mp4" 0.30 -
fi

echo "— 编码检索与流式问答 (检索=${SEARCH_S}s, 回答=${ANSWER_S}s)"
WAIT_S=$(python3 -c "print(round(float('$ANSWER') - float('$SEND'), 2))")
if python3 -c "import sys; sys.exit(0 if float('$WAIT_S') > 13.0 else 1)"; then
  ASK_CUT_END=$(python3 -c "print(round(float('$SEND') + 9.0, 2))")
  ASK_RESUME=$(python3 -c "print(round(float('$ANSWER') - 2.2, 2))")
  ASK_HEAD=$(python3 -c "print(round(float('$SEND') + 3.8, 2))")
  python3 -c "open('$BUILD/skip_ask.txt','w').write('已快进 · 实测检索 ${SEARCH_S} 秒 · 回答 ${ANSWER_S} 秒')"
  enc "$CLIPS/ask.webm" "$SEG/04a.mp4" 0.30 "$ASK_CUT_END" \
    "drawtext=fontfile=$FONT:textfile=$BUILD/skip_ask.txt:fontcolor=0xA8442F:fontsize=28:box=1:boxcolor=0xF3F0E7@0.94:boxborderw=14:x=(w-text_w)/2:y=h-120:enable='gte(t,$ASK_HEAD)'"
  enc "$CLIPS/ask.webm" "$SEG/04b.mp4" "$ASK_RESUME" -
else
  enc "$CLIPS/ask.webm" "$SEG/04.mp4" 0.30 -
fi

echo "— 编码操作台 v2（总览 + 移动互联）与片尾"
enc "$CLIPS/ops.webm"        "$SEG/05.mp4" 0.30 -
enc "$CLIPS/card-outro.webm" "$SEG/06.mp4" 0.30 4.00 "fade=t=out:st=3.3:d=0.7"

: > "$SEG/list.txt"
for f in "$SEG"/0*.mp4; do echo "file '$f'" >> "$SEG/list.txt"; done

echo "— 拼接"
ffmpeg -v error -y -f concat -safe 0 -i "$SEG/list.txt" -c copy -movflags +faststart "$OUT/demo.mp4"

VID_DUR=$(ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 "$OUT/demo.mp4")
echo "— 合成背景音乐 (duration=${VID_DUR}s)"
DEMO_DUR="$VID_DUR" /home/shike/文档/book-corpus/.venv/bin/python "$HERE/make_music.py" || DEMO_DUR="$VID_DUR" python3 "$HERE/make_music.py"
ffmpeg -v error -y -i "$OUT/demo.mp4" -i "$BUILD/music.wav" -map 0:v:0 -map 1:a:0 \
  -c:v copy -c:a aac -b:a 192k -af "loudnorm=I=-24:TP=-6:LRA=7" \
  -movflags +faststart -shortest "$BUILD/demo+mux.mp4"
mv "$BUILD/demo+mux.mp4" "$OUT/demo.mp4"

ffprobe -v error -show_entries format=duration,size -of default=nw=1 "$OUT/demo.mp4"
echo "— 封面 (取伴读防重叠蓝图画面)"
cp "$OUT/shots/03-workbench-blueprint.png" /tmp/poster_src.png 2>/dev/null || cp "$OUT/shots/02-workbench-map.png" /tmp/poster_src.png 2>/dev/null || true
if [ -f /tmp/poster_src.png ]; then
  ffmpeg -v error -y -i /tmp/poster_src.png -q:v 3 "$OUT/poster.jpg"
  rm -f /tmp/poster_src.png
else
  ffmpeg -v error -y -ss 20 -i "$OUT/demo.mp4" -frames:v 1 -q:v 3 "$OUT/poster.jpg"
fi
echo "写好了：$OUT/demo.mp4"
