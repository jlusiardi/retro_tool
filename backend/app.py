from flask import Flask, request
from flask_socketio import SocketIO, emit, join_room
import os
import uuid
from flask_redis import FlaskRedis
import json
from flask_cors import CORS

RETRO_DELETE_AGE = 24 * 60 * 60

socketio = SocketIO()


def saveRetro(retro):
    ext_id = retro["extId"]
    redis_client.set(f"retro_{ext_id}", json.dumps(retro), ex=RETRO_DELETE_AGE)


def load_retro(retroId):
    data = redis_client.get(f"retro_{retroId}")
    if not data:
        app.logger.error("retro %s not found", retroId)
        emit("retro_not_found")
        return
    return json.loads(data)


def getRemainingTime(retro):
    retroId = retro["extId"]
    if not retro["started"]:
        return retro["duration"]
    return max(0, redis_client.ttl(f"retrotimer_{retroId}"))


def prepareRetroData(retroData, participantId, ttl=0):
    def prepareEntry(x, pId):
        own_vote = ""
        for v in ["up", "down"]:
            if pId in x[v]:
                own_vote = v
        return {
            "extId": x["extId"],
            "text": x["text"],
            "mine": x["author"] == participantId,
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
        "average_mood": sum([int(retroData["moods"][x]) for x in retroData["moods"]])
        / len(retroData["moods"])
        if len(retroData["moods"]) > 0
        else None,
        "participants": len(retroData["participants"]),
        "participants_ready": len(retroData["participants_ready"]),
        "own_mood": retroData["moods"].get(participantId),
        "own_readiness": participantId in retroData["participants_ready"],
        "good": [prepareEntry(x, participantId) for x in retroData["good"]],
        "bad": [prepareEntry(x, participantId) for x in retroData["bad"]],
        "todo": [prepareEntry(x, participantId) for x in retroData["todo"]],
        "canStart": (participantId == retroData["participants"][0]["extId"])
        and (retroData["started"] is False),
    }
    return preparedRetro


def create_app():
    app = Flask(__name__)
    CORS(app, resources={r"/*": {"origins": "*"}})
    redis_client = FlaskRedis(app)
    app.config["SECRET_KEY"] = os.getenv("SECRET_KEY")
    app.config["REDIS_URL"] = os.getenv("REDIS_URL") or "redis://localhost"
    redis_client = FlaskRedis(app)
    socketio.init_app(app, cors_allowed_origins="*")

    return app, redis_client


app, redis_client = create_app()


@app.route("/api/retro", methods=["POST"])
def createRetroJson():
    data = request.json
    ext_id = str(uuid.uuid4())
    duration = data.get("duration", 600)
    title = data.get("title", "")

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
    return json.dumps(ext_id)


@socketio.on("connect")
def handle_connect():
    id = request.args.get("retroId")
    app.logger.debug("handle_connect to %s", id)
    # join the retro room on connect
    join_room(id)
    emit("connected")


@socketio.on("get_retro_for")
def handle_get_retro_for(retroId, participantId):
    app.logger.debug("get_retro_for %s %s", retroId, participantId)
    retro = load_retro(retroId)
    if not retro:
        return

    ttl = ttl = getRemainingTime(retro)
    emit("transmit_retro", json.dumps(prepareRetroData(retro, participantId, ttl)))


@socketio.on("request_data")
def handle_request_data(retroId, participantId):
    retro = load_retro(retroId)
    if not retro:
        return

    ttl = ttl = getRemainingTime(retro)
    emit("transmit_retro", json.dumps(prepareRetroData(retro, participantId, ttl)))


@socketio.on("disconnect")
def handle_disconnect():
    app.logger.debug("Client disconnected")


@socketio.on("join")
def handle_join(retroId, participantId=None):
    app.logger.debug("%s %s joined ", retroId, participantId)
    retro = load_retro(retroId)
    if not retro:
        return

    if participantId:
        already_in_retro = (
            len([x for x in retro["participants"] if x["extId"] == participantId]) > 0
        )
        if already_in_retro:
            p_ext_id = participantId
        else:
            newParticipant = {
                "extId": participantId,
            }
            retro["participants"].append(newParticipant)
    else:
        p_ext_id = str(uuid.uuid4())
        newParticipant = {
            "extId": p_ext_id,
        }
        retro["participants"].append(newParticipant)
    saveRetro(retro)

    join_room(retroId)
    emit("joined", p_ext_id)


@socketio.on("join")
def handle_join(extId, participantId=None):
    print("=====> join " + extId, participantId, sep=" - ")
    retro = redis_client.get(f"retro_{extId}")

    retro = json.loads(retro)

    ps = retro["participants"]
    print(f"participants: {ps}")
    if participantId:
        already_in_retro = (
            len([x for x in retro["participants"] if x["extId"] == participantId]) > 0
        )
        if already_in_retro:
            p_ext_id = participantId
        else:
            newParticipant = {
                "extId": participantId,
            }
            retro["participants"].append(newParticipant)
    else:
        p_ext_id = str(uuid.uuid4())
        newParticipant = {
            "extId": p_ext_id,
        }
        retro["participants"].append(newParticipant)
    ps = retro["participants"]
    print(f"participants: {ps}")
    saveRetro(retro)

    join_room(extId)
    print("Client joined", p_ext_id)
    emit("joined", p_ext_id)


@socketio.on("mood_change")
def handle_mood_update(retroId, participantId, mood):
    app.logger.debug("%s %s changed mood to %s", retroId, participantId, mood)
    retro = load_retro(retroId)
    if not retro:
        return

    retro["moods"][participantId] = min(10, max(1, mood))
    saveRetro(retro)

    join_room(retroId)
    getRemainingTime(retro)
    emit(
        "retro_updated",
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
    app.logger.debug("%s %s add positive point", retroId, participantId)
    retro = load_retro(retroId)
    if not retro:
        return
    if text:
        retro["good"].append(createEntry(text, participantId))
        saveRetro(retro)

    join_room(retroId)

    getRemainingTime(retro)
    emit(
        "retro_updated",
        to=retroId,
    )


@socketio.on("negativ_added")
def handle_negativ_added(retroId, participantId, text):
    app.logger.debug("%s %s add negativ point", retroId, participantId)
    retro = load_retro(retroId)
    if not retro:
        return
    if text:
        retro["bad"].append(createEntry(text, participantId))
        saveRetro(retro)

    join_room(retroId)
    redis_client.ttl(f"retrotimer_{retroId}")
    emit(
        "retro_updated",
        to=retroId,
    )


@socketio.on("todo_added")
def handle_todo_added(retroId, participantId, text):
    app.logger.debug("%s %s add todo point", retroId, participantId)
    retro = load_retro(retroId)
    if not retro:
        return
    if text:
        retro["todo"].append(createEntry(text, participantId))
        saveRetro(retro)

    join_room(retroId)
    getRemainingTime(retro)
    emit(
        "retro_updated",
        to=retroId,
    )


@socketio.on("comment_removed")
def handle_comment_removed(retroId, participantId, commentId):
    app.logger.debug("%s %s handle comment removed", retroId, participantId)
    retro = load_retro(retroId)
    if not retro:
        return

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
    getRemainingTime(retro)
    emit(
        "retro_updated",
        to=retroId,
    )


@socketio.on("comment_edited")
def handle_comment_edited(retroId, participantId, commentId, text):
    app.logger.debug(
        "%s %s handle comment %s: %s", retroId, participantId, commentId, text
    )

    retro = load_retro(retroId)
    if not retro:
        return

    if text:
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
    getRemainingTime(retro)
    emit(
        "retro_updated",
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

    app.logger.debug("%s thumb up", participantId)

    retro = load_retro(retroId)
    if not retro:
        return

    for c in retro["good"]:
        handle_comment(c)
    for c in retro["bad"]:
        handle_comment(c)
    for c in retro["todo"]:
        handle_comment(c)
    saveRetro(retro)
    join_room(retroId)
    getRemainingTime(retro)
    emit(
        "retro_updated",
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

    app.logger.debug("%s thumb down", participantId)

    retro = load_retro(retroId)
    if not retro:
        return
    for c in retro["good"]:
        handle_comment(c)
    for c in retro["bad"]:
        handle_comment(c)
    for c in retro["todo"]:
        handle_comment(c)
    saveRetro(retro)
    join_room(retroId)
    emit(
        "retro_updated",
        to=retroId,
    )


@socketio.on("remark_added")
def handle_remark_added(retroId, participantId, commentId, text):
    def handle_comment(comment):
        if comment["extId"] == commentId:
            comment["comments"].append({"extId": str(uuid.uuid4()), "text": text})

    app.logger.debug("%s handle remark added: %s", participantId, text)
    retro = load_retro(retroId)
    if not retro:
        return
    if text:
        for c in retro["good"]:
            handle_comment(c)
        for c in retro["bad"]:
            handle_comment(c)
        for c in retro["todo"]:
            handle_comment(c)

        saveRetro(retro)

    join_room(retroId)
    emit(
        "retro_updated",
        to=retroId,
    )


@socketio.on("remark_removed")
def handle_remark_removed(retroId, participantId, commentId, remarkId):
    def handle_comment(comment):
        if comment["extId"] == commentId:
            comment["comments"] = [
                r for r in comment["comments"] if r["extId"] != remarkId
            ]
            print(comment["comments"], remarkId)

    app.logger.debug("%s handle remark removed", participantId)
    retro = load_retro(retroId)
    if not retro:
        return

    # find and remove remark
    for c in retro["good"]:
        handle_comment(c)
    for c in retro["bad"]:
        handle_comment(c)
    for c in retro["todo"]:
        handle_comment(c)

    saveRetro(retro)

    join_room(retroId)
    emit(
        "retro_updated",
        to=retroId,
    )


@socketio.on("remark_edited")
def handle_remark_edited(retroId, participantId, commentId, remarkId, text):
    def handle_comment(comment):
        if comment["extId"] == commentId:
            for r in comment["comments"]:
                if r["extId"] == remarkId:
                    r["text"] = text

    app.logger.debug("%s handle remark edited: %s", participantId, text)
    retro = load_retro(retroId)
    if not retro:
        return
    if text:
        for c in retro["good"]:
            handle_comment(c)
        for c in retro["bad"]:
            handle_comment(c)
        for c in retro["todo"]:
            handle_comment(c)

        saveRetro(retro)

    join_room(retroId)
    emit(
        "retro_updated",
        to=retroId,
    )


@socketio.on("participant_ready")
def handle_participant_ready(retroId, participantId):
    app.logger.debug("%s is ready", participantId)
    retro = load_retro(retroId)
    if not retro:
        return

    retro["participants_ready"].append(participantId)
    retro["participants_ready"] = list(set(retro["participants_ready"]))

    saveRetro(retro)

    join_room(retroId)
    emit(
        "retro_updated",
        to=retroId,
    )


@socketio.on("toggle_participant_ready")
def handle_toggle_participant_ready(retroId, participantId):
    retro = load_retro(retroId)
    if not retro:
        return
    app.logger.debug(
        "%s toggling ready state in %s to %s",
        participantId,
        retroId,
        participantId not in retro["participants_ready"],
    )
    if participantId not in retro["participants_ready"]:
        retro["participants_ready"].append(participantId)
        retro["participants_ready"] = list(set(retro["participants_ready"]))
    else:
        retro["participants_ready"].remove(participantId)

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
    app.logger.debug("start %s / %s", retroId, participantId)
    retro = load_retro(retroId)
    if not retro:
        return
    if participantId == retro["participants"][0]["extId"]:
        retro["started"] = True
        saveRetro(retro)
        redis_client.set(f"retrotimer_{retroId}", "timer", ex=retro["duration"])
    join_room(retroId)
    emit(
        "retro_updated",
        to=retroId,
    )


@socketio.on("participant_not_ready")
def handle_participant_not_ready(retroId, participantId):
    app.logger.debug("%s is not ready anymore", retroId)
    retro = load_retro(retroId)
    if not retro:
        return
    pr = set(retro["participants_ready"])
    if participantId in pr:
        pr.remove(participantId)
    retro["participants_ready"] = list(pr)

    saveRetro(retro)

    join_room(retroId)
    emit(
        "retro_updated",
        to=retroId,
    )


if __name__ == "__main__":
    host = os.getenv("HOST") or "127.0.0.1"
    socketio.run(app, host=host)
