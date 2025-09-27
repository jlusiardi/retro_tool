from flask import Flask, render_template, redirect, url_for, request, session
from flask_socketio import SocketIO, emit, join_room, send
import os
import uuid
from flask_redis import FlaskRedis
import json
import html
import time

RETRO_DELETE_AGE = 24 * 60 * 60

RETRO_DELETE_AGE = 24 * 60 * 60

socketio = SocketIO()

def saveRetro(retro):
    ext_id = retro["extId"]
    redis_client.set(f"retro_{ext_id}", json.dumps(retro), ex=RETRO_DELETE_AGE)


def saveRetro(retro):
    ext_id = retro["extId"]
    redis_client.set(f"retro_{ext_id}", json.dumps(retro), ex=RETRO_DELETE_AGE)


def getRemainingTime(retro):
    retroId = retro["extId"]
    if not retro["started"]:
        return retro["duration"]
    return redis_client.ttl(f"retrotimer_{retroId}")


def prepareRetroData(retroData, participantId, ttl=0):
    def prepareEntry(x, pId):
        own_vote = ""
        for v in ["up", "down"]:
            if pId in x[v]:
                own_vote = v
        return {
            "extId": x["extId"],
            "text": x["text"],
            "author": x["author"],
            "up": len(x["up"]),
            "down": len(x["down"]),
            "own_vote": own_vote,
            "comments": x["comments"],
        }

    preparedRetro = {
        "title": retroData["title"],
        "remainingTime": ttl,
        "started": retroData["started"],
        "extId": retroData["extId"],
        "moods": retroData["moods"],
        "average_mood": sum([int(retroData["moods"][x]) for x in retroData["moods"]])/len(retroData["moods"]) if len(retroData["moods"]) > 0 else None,
        "participants": len(retroData["participants"]),
        "participants_ready": len(retroData["participants_ready"]),
        "own_readiness": participantId in retroData["participants_ready"],
        "good": [prepareEntry(x, participantId) for x in retroData["good"]],
        "bad": [prepareEntry(x, participantId) for x in retroData["bad"]],
        "todo": [prepareEntry(x, participantId) for x in retroData["todo"]],
        "canStart": (participantId == retroData["participants"][0]["extId"]) and (retroData["started"] is False)
    }
    return preparedRetro


def create_app():
    app = Flask(__name__)
    app.config["SECRET_KEY"] = os.getenv("SECRET_KEY")
    app.config["REDIS_URL"] = os.getenv("REDIS_URL") or "redis://localhost"
    redis_client = FlaskRedis(app)
    socketio.init_app(app)

    return app, redis_client


app, redis_client = create_app()


@app.route("/")
def home():
    return render_template("index.html")


@app.route("/create-retro")
def createRetro():
    ext_id = str(uuid.uuid4())
    duration = request.args.get("duration", 600)
    title = request.args.get("title", "")

    newRetro = {
        "extId": ext_id,
        "title": title,
        "participants": [],
        "moods": {},
        "good": [],
        "bad": [],
        "todo": [],
        "participants_ready": [],
        "duration": duration,
        "started": False,
    }
    saveRetro(newRetro)
    return redirect(url_for("performRetro", rExtId=ext_id))


@app.route("/retro/<extId>")
def joinRetro(extId):
    # load retro from redis
    retro = redis_client.get(f"retro_{extId}")
    # if no retro was found, redirect to retro creation
    if not retro:
        return redirect(url_for("createRetro"))
    retro = json.loads(retro)

    p_ext_id = str(uuid.uuid4())
    newParticipant = {
        "extId": p_ext_id,
    }
    retro["participants"].append(newParticipant)
    saveRetro(retro)
    session[f"participantId_4_{extId}"] = p_ext_id
    return redirect(url_for("performRetro", rExtId=retro["extId"]))


@app.route("/retro/<rExtId>/participant")
def performRetro(rExtId):
    if f"participantId_4_{rExtId}" not in session:
        return redirect(url_for("joinRetro", extId=rExtId))

    pExtId = session[f"participantId_4_{rExtId}"]
    # load retro from redis
    retro = redis_client.get(f"retro_{rExtId}")
    # if no retro was found, redirect to retro creation
    if not retro:
        return redirect(url_for("createRetro"))
    retro = json.loads(retro)

    pExtId = session[f"participantId_4_{rExtId}"]
    participant = [p for p in retro["participants"] if p["extId"] == pExtId][0]
    # participant not found? simply rejoin
    if not participant:
        return redirect(url_for("joinRetro", extId=rExtId))

    return render_template("retro.html", participant=participant, retro=retro)


@socketio.on("connect")
def handle_connect():
    # join the retro room on connect
    join_room(request.args.get("retroId"))
    emit("connected")


@socketio.on("request_data")
def handle_request_data(retroId, participantId):
    print("request_data", retroId, participantId)
    raw_retro = redis_client.get(f"retro_{retroId}")
    # ignore missing retros
    if not raw_retro:
        return
    retro = json.loads(redis_client.get(f"retro_{retroId}"))
    ttl = ttl = getRemainingTime(retro)
    emit("transmit_retro", json.dumps(prepareRetroData(retro, participantId, ttl)))


@socketio.on("disconnect")
def handle_disconnect():
    print("Client disconnected")


@socketio.on("join")
def handle_join(data):
    join_room(data["retro"])
    print("Client joined", data)
    send("event", to=data["retro"])


@socketio.on("mood_change")
def handle_mood_update(retroId, participantId, mood):
    print(f"{participantId} changed mood to {mood}")
    retro = json.loads(redis_client.get(f"retro_{retroId}"))
    retro["moods"][participantId] = min(10, max(1, mood))
    saveRetro(retro)

    join_room(retroId)
    ttl = getRemainingTime(retro)
    emit(
        "transmit_retro",
        json.dumps(prepareRetroData(retro, participantId, ttl)),
        to=retroId,
    )


def createEntry(text, participantId):
    return {
        "extId": str(uuid.uuid4()),
        "text": text,
        "author": participantId,
        "up": {},
        "down": {},
        "comments": [],
    }


@socketio.on("positiv_added")
def handle_positiv_added(retroId, participantId, text):
    print(f"{participantId} add positive point")
    text = html.escape(text)
    retro = json.loads(redis_client.get(f"retro_{retroId}"))
    retro["good"].append(createEntry(text, participantId))
    saveRetro(retro)

    join_room(retroId)

    ttl = getRemainingTime(retro)
    emit(
        "transmit_retro",
        json.dumps(prepareRetroData(retro, participantId, ttl)),
        to=retroId,
    )


@socketio.on("negativ_added")
def handle_negativ_added(retroId, participantId, text):
    print(f"{participantId} add negativ point")
    text = html.escape(text)
    retro = json.loads(redis_client.get(f"retro_{retroId}"))
    retro["bad"].append(createEntry(text, participantId))
    saveRetro(retro)

    join_room(retroId)
    ttl = redis_client.ttl(f"retrotimer_{retroId}")
    emit(
        "transmit_retro",
        json.dumps(prepareRetroData(retro, participantId, ttl)),
        to=retroId,
    )


@socketio.on("todo_added")
def handle_todo_added(retroId, participantId, text):
    print(f"{participantId} add todo point")
    text = html.escape(text)
    retro = json.loads(redis_client.get(f"retro_{retroId}"))
    retro["todo"].append(createEntry(text, participantId))
    saveRetro(retro)

    join_room(retroId)
    ttl = getRemainingTime(retro)
    emit(
        "transmit_retro",
        json.dumps(prepareRetroData(retro, participantId, ttl)),
        to=retroId,
    )


@socketio.on("comment_removed")
def handle_comment_removed(retroId, participantId, commentId):
    print(f"{participantId} handle comment removed")
    retro = json.loads(redis_client.get(f"retro_{retroId}"))
    retro["good"] = [
        g
        for g in retro["good"]
        if g["extId"] != commentId or g["author"] != participantId
    ]
    retro["bad"] = [
        g
        for g in retro["bad"]
        if g["extId"] != commentId or g["author"] != participantId
    ]
    retro["todo"] = [
        g
        for g in retro["todo"]
        if g["extId"] != commentId or g["author"] != participantId
    ]
    saveRetro(retro)

    join_room(retroId)
    ttl = getRemainingTime(retro)
    emit(
        "transmit_retro",
        json.dumps(prepareRetroData(retro, participantId, ttl)),
        to=retroId,
    )


@socketio.on("comment_edited")
def handle_comment_edited(retroId, participantId, commentId, text):
    print(f"{retroId} {participantId} handle comment {commentId} {text}")
    text = html.escape(text)
    retro = json.loads(redis_client.get(f"retro_{retroId}"))
    for c in retro["good"]:
        if c["extId"] == commentId and c["author"] == participantId:
            c["text"] = text
            break
    for c in retro["bad"]:
        if c["extId"] == commentId and c["author"] == participantId:
            c["text"] = text
            break
    for c in retro["todo"]:
        if c["extId"] == commentId and c["author"] == participantId:
            c["text"] = text
            break
    saveRetro(retro)
    join_room(retroId)
    ttl = getRemainingTime(retro)
    emit(
        "transmit_retro",
        json.dumps(prepareRetroData(retro, participantId, ttl)),
        to=retroId,
    )


@socketio.on("thumb_up")
def handle_thumb_up(retroId, participantId, commentId):
    def handle_comment(comment):
        if comment["extId"] == commentId:
            if participantId in comment["up"]:
                del comment["up"][participantId]
            else:
                comment["up"][participantId] = True
                if participantId in c["down"]:
                    del comment["down"][participantId]

    retro = json.loads(redis_client.get(f"retro_{retroId}"))
    for c in retro["good"]:
        handle_comment(c)
    for c in retro["bad"]:
        handle_comment(c)
    for c in retro["todo"]:
        handle_comment(c)
    saveRetro(retro)
    join_room(retroId)
    ttl = getRemainingTime(retro)
    emit(
        "transmit_retro",
        json.dumps(prepareRetroData(retro, participantId, ttl)),
        to=retroId,
    )


@socketio.on("thumb_down")
def handle_thumb_down(retroId, participantId, commentId):
    def handle_comment(comment):
        if comment["extId"] == commentId:
            if participantId in comment["down"]:
                del comment["down"][participantId]
            else:
                comment["down"][participantId] = True
                if participantId in comment["up"]:
                    del comment["up"][participantId]

    retro = json.loads(redis_client.get(f"retro_{retroId}"))
    for c in retro["good"]:
        handle_comment(c)
    for c in retro["bad"]:
        handle_comment(c)
    for c in retro["todo"]:
        handle_comment(c)
    saveRetro(retro)
    join_room(retroId)
    ttl = getRemainingTime(retro)
    emit(
        "transmit_retro",
        json.dumps(prepareRetroData(retro, participantId, ttl)),
        to=retroId,
    )


@socketio.on("remark_added")
def handle_remark_added(retroId, participantId, commentId, text):
    def handle_comment(comment):
        if comment["extId"] == commentId:
            comment["comments"].append({"extId": str(uuid.uuid4()), "text": text})

    print(f"{participantId} handle remark added")
    retro = json.loads(redis_client.get(f"retro_{retroId}"))

    for c in retro["good"]:
        handle_comment(c)
    for c in retro["bad"]:
        handle_comment(c)
    for c in retro["todo"]:
        handle_comment(c)

    saveRetro(retro)

    join_room(retroId)
    ttl = getRemainingTime(retro)
    emit(
        "transmit_retro",
        json.dumps(prepareRetroData(retro, participantId, ttl)),
        to=retroId,
    )


@socketio.on("remark_removed")
def handle_remark_removed(retroId, participantId, commentId, remarkId):
    def handle_comment(comment):
        if comment["extId"] == commentId:
            comment["comments"] = [
                r for r in comment["comments"] if r["extId"] != remarkId
            ]

    print(f"{participantId} handle remark removed")
    retro = json.loads(redis_client.get(f"retro_{retroId}"))

    # find and remove remark
    for c in retro["good"]:
        handle_comment(c)
    for c in retro["bad"]:
        handle_comment(c)
    for c in retro["todo"]:
        handle_comment(c)

    saveRetro(retro)

    join_room(retroId)
    ttl = getRemainingTime(retro)
    emit(
        "transmit_retro",
        json.dumps(prepareRetroData(retro, participantId, ttl)),
        to=retroId,
    )


@socketio.on("remark_edited")
def handle_remark_edited(retroId, participantId, commentId, remarkId, text):
    def handle_comment(comment):
        if comment["extId"] == commentId:
            for r in comment["comments"]:
                if r["extId"] == remarkId:
                    r["text"] = text

    print(f"{participantId} handle remark edited")
    retro = json.loads(redis_client.get(f"retro_{retroId}"))

    for c in retro["good"]:
        handle_comment(c)
    for c in retro["bad"]:
        handle_comment(c)
    for c in retro["todo"]:
        handle_comment(c)

    saveRetro(retro)

    join_room(retroId)
    ttl = getRemainingTime(retro)
    emit(
        "transmit_retro",
        json.dumps(prepareRetroData(retro, participantId, ttl)),
        to=retroId,
    )


@socketio.on("participant_ready")
def handle_participant_ready(retroId, participantId):
    print(f"{participantId} is ready")
    retro = json.loads(redis_client.get(f"retro_{retroId}"))

    retro["participants_ready"].append(participantId)
    retro["participants_ready"] = list(set(retro["participants_ready"]))

    saveRetro(retro)

    join_room(retroId)
    ttl = getRemainingTime(retro)
    emit(
        "transmit_retro",
        json.dumps(prepareRetroData(retro, participantId, ttl)),
        to=retroId,
    )


@socketio.on("start_retro")
def handle_start_retro(retroId, participantId):
    print(f"start {retroId}")
    retro = json.loads(redis_client.get(f"retro_{retroId}"))
    starter = retro["participants"]
    participantId = session[f"participantId_4_{retroId}"]
    if participantId == retro["participants"][0]["extId"]:
        retro["started"] = True
        saveRetro(retro)
        redis_client.set(f"retrotimer_{retroId}", "timer", ex=retro["duration"])
    join_room(retroId)
    ttl = getRemainingTime(retro)
    emit(
        "transmit_retro",
        json.dumps(prepareRetroData(retro, participantId, ttl)),
        to=retroId,
    )


@socketio.on("participant_not_ready")
def handle_participant_not_ready(retroId, participantId):
    print(f"{participantId} is not ready anymore")
    retro = json.loads(redis_client.get(f"retro_{retroId}"))

    pr = set(retro["participants_ready"])
    if participantId in pr:
        pr.remove(participantId)
    retro["participants_ready"] = list(pr)

    saveRetro(retro)

    join_room(retroId)
    ttl = redis_client.ttl(f"retrotimer_{retroId}")
    emit(
        "transmit_retro",
        json.dumps(prepareRetroData(retro, participantId, ttl)),
        to=retroId,
    )


if __name__ == "__main__":
    host = os.getenv("HOST") or "127.0.0.1"
    socketio.run(app, host=host)
