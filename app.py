from flask import Flask, render_template, redirect, url_for, request
from flask_socketio import SocketIO, emit, join_room, send
from dotenv import load_dotenv
import os
import uuid
from flask_redis import FlaskRedis
import json

load_dotenv()  # Load environment variables from .env file
socketio = SocketIO()


def prepareRetroData(retroData, participantId, ttl=0):
    preparedRetro = {
        "remainingTime": ttl,
        "extId": retroData["extId"],
        "moods": retroData["moods"],
        "participants": len(retroData["participants"]),
        "good": [
            {"extId": x["extId"], "text": x["text"], "author": x["author"]}
            for x in retroData["good"]
        ],
        "bad": [
            {"extId": x["extId"], "text": x["text"], "author": x["author"]}
            for x in retroData["bad"]
        ],
        "todo": [
            {"extId": x["extId"], "text": x["text"], "author": x["author"]}
            for x in retroData["todo"]
        ],
    }
    return preparedRetro


def create_app():
    app = Flask(__name__)
    redis_client = FlaskRedis(app)
    app.config["SECRET_KEY"] = os.getenv("SECRET_KEY")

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

    newRetro = {
        "extId": ext_id,
        "participants": [],
        "moods": {},
        "good": [],
        "bad": [],
        "todo": [],
    }
    redis_client.set(f"retro_{ext_id}", json.dumps(newRetro))
    redis_client.set(f"retrotimer_{ext_id}", "timer", ex=duration)
    return redirect(url_for("performRetro", rExtId=ext_id, pExtId="0"))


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
    redis_client.set(f"retro_{extId}", json.dumps(retro))
    return redirect(
        url_for("performRetro", rExtId=retro["extId"], pExtId=newParticipant["extId"])
    )


@app.route("/retro/<rExtId>/participant/<pExtId>")
def performRetro(rExtId, pExtId):
    # load retro from redis
    retro = redis_client.get(f"retro_{rExtId}")
    # if no retro was found, redirect to retro creation
    if not retro:
        return redirect(url_for("createRetro"))
    retro = json.loads(retro)

    participant = [p for p in retro["participants"] if p["extId"] == pExtId]
    # participant not found? simply rejoin
    if not participant:
        return redirect(url_for("joinRetro", extId=rExtId))

    return render_template("retro.html", participant=participant[0], retro=retro)


@socketio.on("connect")
def handle_connect():
    # join the retro room on connect
    join_room(request.args.get("retroId"))
    emit("connected")


@socketio.on("request_data")
def handle_request_data(retroId, participantId):
    # which retro are we connected to?
    print("request_data", retroId, participantId)
    retro = json.loads(redis_client.get(f"retro_{retroId}"))
    ttl = redis_client.ttl(f"retrotimer_{retroId}")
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
    retro["moods"][participantId] = mood
    redis_client.set(f"retro_{retroId}", json.dumps(retro))

    join_room(retroId)
    ttl = redis_client.ttl(f"retrotimer_{retroId}")
    emit(
        "transmit_retro",
        json.dumps(prepareRetroData(retro, participantId, ttl)),
        to=retroId,
    )


@socketio.on("positiv_added")
def handle_positiv_added(retroId, participantId, text):
    print(f"{participantId} add positive point")
    retro = json.loads(redis_client.get(f"retro_{retroId}"))
    retro["good"].append(
        {"extId": str(uuid.uuid4()), "text": text, "author": participantId}
    )
    redis_client.set(f"retro_{retroId}", json.dumps(retro))

    join_room(retroId)

    ttl = redis_client.ttl(f"retrotimer_{retroId}")
    emit(
        "transmit_retro",
        json.dumps(prepareRetroData(retro, participantId, ttl)),
        to=retroId,
    )


@socketio.on("negativ_added")
def handle_negativ_added(retroId, participantId, text):
    print(f"{participantId} add negativ point")
    retro = json.loads(redis_client.get(f"retro_{retroId}"))
    retro["bad"].append(
        {"extId": str(uuid.uuid4()), "text": text, "author": participantId}
    )
    redis_client.set(f"retro_{retroId}", json.dumps(retro))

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
    retro = json.loads(redis_client.get(f"retro_{retroId}"))
    retro["todo"].append(
        {"extId": str(uuid.uuid4()), "text": text, "author": participantId}
    )
    redis_client.set(f"retro_{retroId}", json.dumps(retro))

    join_room(retroId)
    ttl = redis_client.ttl(f"retrotimer_{retroId}")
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
    redis_client.set(f"retro_{retroId}", json.dumps(retro))

    join_room(retroId)
    ttl = redis_client.ttl(f"retrotimer_{retroId}")
    emit(
        "transmit_retro",
        json.dumps(prepareRetroData(retro, participantId, ttl)),
        to=retroId,
    )


@socketio.on("comment_edited")
def handle_comment_edited(retroId, participantId, commentId, text):
    print(f"{retroId} {participantId} handle comment {commentId} {text}")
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
    redis_client.set(f"retro_{retroId}", json.dumps(retro))
    join_room(retroId)
    ttl = redis_client.ttl(f"retrotimer_{retroId}")
    emit(
        "transmit_retro",
        json.dumps(prepareRetroData(retro, participantId, ttl)),
        to=retroId,
    )


if __name__ == "__main__":
    socketio.run(app, debug=True)
