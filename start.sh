#!/bin/sh

if [ -z ${SECRET_KEY} ]
then
    echo "export SECRET_KEY env variable to launch!"
    exit 1
fi

npm install
./node_modules/.bin/tsc
python3 app.py
