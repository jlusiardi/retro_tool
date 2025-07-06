from flask import Flask, render_template, redirect, url_for
from flask_socketio import SocketIO, emit,join_room,send
from flask_sqlalchemy import SQLAlchemy
from dotenv import load_dotenv
import os
import uuid


load_dotenv()  # Load environment variables from .env file
db = SQLAlchemy()
socketio = SocketIO()

def create_app():
    app = Flask(__name__)
    app.config['SQLALCHEMY_DATABASE_URI'] = os.getenv('DATABASE_URL', 'sqlite:///file.db')
    app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
    app.config['SECRET_KEY'] = os.getenv('SECRET_KEY')
    
    db.init_app(app)
    socketio.init_app(app)
    
    return app

app = create_app()

class Retro(db.Model):
    __tablename__ = 'retros'
    id = db.Column(db.Integer, primary_key=True)
    extId = db.Column(db.String(36), unique=True, nullable=False)
    participants = db.relationship('Participant', backref='participant', lazy=True)


class Participant(db.Model):
    __tablename__ = 'participants'
    id = db.Column(db.Integer, primary_key=True)
    extId = db.Column(db.String(36), unique=True, nullable=False)
    retroId = db.Column(db.Integer, db.ForeignKey('retros.id'), nullable=False)


@app.route('/')
def home():
    return render_template('index.html')


@app.route('/create-retro')
def createRetro():
    newRetro = Retro(extId=str(uuid.uuid4()))
    db.session.add(newRetro)
    db.session.commit()
    return render_template('newRetro.html',retro=newRetro)


@app.route('/retro/<extId>')
def joinRetro(extId):
    retro = Retro.query.filter_by(extId=extId).one()
    newParticipant = Participant(extId=str(uuid.uuid4()), retroId=retro.id)
    db.session.add(newParticipant)
    db.session.commit()
    return redirect(url_for('performRetro', rExtId=retro.extId, pExtId=newParticipant.extId))


@app.route('/retro/<rExtId>/participant/<pExtId>')
def performRetro(rExtId, pExtId):
    retro = Retro.query.filter_by(extId=rExtId).one()
    participant = Participant.query.filter_by(extId=pExtId).one()
    return render_template('retro.html',participant=participant,retro=retro)


@app.route('/list-retro')
def listRetros():
    allRetros = Retro.query.all()
    return render_template('allRetros.html',retros=allRetros)


@socketio.on('connect')
def handle_connect(data):
    print('Client connected',data)
    emit('server_response', {'data': 'Connected'})


@socketio.on('disconnect')
def handle_disconnect():
    print('Client disconnected')


@socketio.on('join')
def handle_join(data):
    join_room(data['retro'])
    print('Client joined',data)
    send("event",to=data['retro'])


@socketio.on('client_event')
def handle_client_event(json):
    print('Received event: ' + str(json))
    emit('server_response', {'data': 'Message received'})


if __name__ == '__main__':
    socketio.run(app, debug=True)