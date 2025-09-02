#!/bin/sh

INPUT=$1
SIZES="57 60 72 76 114 120 144 152 180"

for SIZE in $SIZES
do
	convert ${INPUT} -resize ${SIZE}x${SIZE} static/icons/apple-touch-icon-${SIZE}.png
done

convert ${INPUT} -resize 192x192 static/icons//android-icon-192x192.png

SIZES="16 32 96"
for SIZE in $SIZES
do
	convert ${INPUT} -resize ${SIZE}x${SIZE} static/icons//favicon-${SIZE}.png
done

