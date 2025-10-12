#!/bin/sh

INPUT=$1
SIZES="57 60 72 76 114 120 144 152 180"

for SIZE in $SIZES
do
	convert ${INPUT} -resize ${SIZE}x${SIZE} frontend/public/apple-touch-icon-${SIZE}.png
done

convert ${INPUT} -resize 192x192 frontend/public/android-icon-192x192.png

SIZES="16 32 96"
for SIZE in $SIZES
do
	convert ${INPUT} -resize ${SIZE}x${SIZE} frontend/public/favicon-${SIZE}.png
done

