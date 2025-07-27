#!/bin/sh

npm install
./node_modules/.bin/tsc
python3 app.py