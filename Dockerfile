# podman build --tag retrotool -f Dockerfile .
# podman network create mynet
# podman run -d --name redis -ti --rm --net mynet redis:latest
# podman run -d -p 8080:5000 --net mynet -ti --rm -e REDIS_URL="redis://redis:6379/0" localhost/retrotool:latest

FROM registry.suse.com/suse/sle15:15.6
ADD . /tmp

RUN set -euo pipefail; \
    zypper -n ref; \
    zypper -n install npm-default; \
    zypper -n clean; \
    cd /tmp; \
    npm install; \
    ./node_modules/.bin/tsc; \
    rm -rf /var/log/{lastlog,tallylog,zypper.log,zypp/history,YaST2}


FROM registry.suse.com/suse/sle15:15.6

ADD . /tmp

RUN set -euo pipefail; \
    zypper -n ref; \
    zypper -n install python311 python311-pip; \
    zypper -n clean; \
    update-alternatives --install /usr/bin/python3 python3 /usr/bin/python3.11 2; \
    cd /tmp; \
    pip3 install -r requirements.txt; \
    rm -rf /var/log/{lastlog,tallylog,zypper.log,zypp/history,YaST2}

COPY --from=0 /tmp/static/retro.js /tmp/static/retro.js

WORKDIR /tmp

CMD ["python3", "app.py"]

