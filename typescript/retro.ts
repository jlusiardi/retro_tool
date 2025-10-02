import { io, Socket } from "socket.io-client";
import { Modal } from "bootstrap";

interface ServerToClientEvents {
    transmit_retro: (participantId: string, mood: number) => void;
    connected: () => void;
    retro_updated: () => void;
}

interface ClientToServerEvents {
    request_data: (retroId: string, participantId: string) => void;
    mood_change: (retroId: string, participantId: string, mood: number) => void;
    positiv_added: (retroId: string, participantId: string, text: string) => void;
    negativ_added: (retroId: string, participantId: string, text: string) => void;
    todo_added: (retroId: string, participantId: string, text: string) => void;
    comment_removed: (retroId: string, participantId: string, commentId: string) => void;
    comment_edited: (retroId: string, participantId: string, commentId: string, text: string) => void;
    thumb_up: (retroId: string, participantId: string, commentId: string) => void;
    thumb_down: (retroId: string, participantId: string, commentId: string) => void;
    remark_added: (retroId: string, participantId: string, commentId: string, text: string) => void;
    remark_removed: (retroId: string, participantId: string, commentId: string, remarkId: string) => void;
    remark_edited: (retroId: string, participantId: string, commentId: string, remarkId: string, text: string) => void;
    participant_ready: (retroId: string, participantId: string) => void;
    participant_not_ready: (retroId: string, participantId: string) => void;
    start_retro: (retroId: string, participantId: string) => void;
    get_retro_for: (retroId: string, participantId: string) => void;
}

class Remark {
    extId: string;
    text: string;
    constructor(data: object) {
        this.extId = data["extId"];
        this.text = data["text"];
    }
}

class Comment {
    extId: string;
    author: string;
    text: string;
    up: number;
    down: number;
    remarks: Array<Remark>;
    own_vote: string;

    constructor(data: object) {
        this.extId = data["extId"];
        this.author = data["author"];
        this.text = data["text"];
        this.up = data["up"];
        this.down = data["down"];
        this.own_vote = data["own_vote"];
        this.remarks = [];
        (data["comments"] as Array<object>).forEach(element => {
            this.remarks.push(new Remark(element));
        });
    }
    public canEdit() {
        return this.author == participantId;
    }
}

class Retro {
    extId: string;
    participants: [];
    participants_ready: number;
    own_readiness: boolean;
    moods: Map<string, number>;
    average_mood: Number | undefined;
    good: Array<Comment>;
    bad: Array<Comment>;
    todo: Array<Comment>;
    remainingTime: number;
    started: boolean;
    title: string;
    canStart: boolean;

    constructor(data: object) {
        this.title = data["title"];
        this.remainingTime = data["remainingTime"];
        this.extId = data["extId"];
        this.participants_ready = data["participants_ready"];
        this.own_readiness = data['own_readiness'];
        this.participants = data["participants"];
        this.started = data["started"];
        this.canStart = data["canStart"];
        this.average_mood = data["average_mood"];
        this.moods = new Map();
        for (let k in (data["moods"] as object)) {
            this.moods.set(k, data["moods"][k]);
        }
        this.good = [];
        (data["good"] as Array<object>).forEach(element => {
            this.good.push(new Comment(element));
        });
        this.bad = [];
        (data["bad"] as Array<object>).forEach(element => {
            this.bad.push(new Comment(element));
        });
        this.todo = [];
        (data["todo"] as Array<object>).forEach(element => {
            this.todo.push(new Comment(element));
        });
    }
}

var socket: Socket<ServerToClientEvents, ClientToServerEvents>;

var retroId: string;
var participantId: string;
var retro: Retro;

function create_or_update_mood(mood: number, participantId: string) {
    var moodOutput: HTMLDivElement = document.getElementById('mood_' + participantId) as HTMLDivElement;
    if (moodOutput == null) {
        var target = document.getElementById('moods');
        moodOutput = document.createElement("div");
        moodOutput.setAttribute("id", 'mood_' + participantId);
        moodOutput.setAttribute('class', "alert alert-light");
        moodOutput.setAttribute('role', "alert");
        target.append(moodOutput);
    }
    switch (mood) {
        case 1:
        case 2:
        case 3:
            moodOutput.innerHTML = mood.toString() + "😞";
            break;
        case 8:
        case 9:
        case 10:
            moodOutput.innerHTML = mood.toString() + "😁";
            break;

        default:
            moodOutput.innerHTML = mood.toString() + "😐";
            break;
    }
}

function formatText(text: string): string {
    return text
        .replace(/\n/g, "<br />")
        .replace(/__(.+?)__/g, "<u>$1</u>")
        .replace(/_(.+?)_/g, "<i>$1</i>")
        .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
        .replace(/`(.+?)`/g, "<code>$1</code>")
}

function displayRemarks(targetElement: HTMLElement, comment: Comment): string {
    var tmp = "";
    targetElement.innerHTML = "";
    comment.remarks.forEach(function (remark: Remark) {
        var deleteButtonId = `${remark.extId}_deleteButton`;
        var editButtonId = `${remark.extId}Button`;
        var textareaId = `${remark.extId}Textarea`;
        targetElement.innerHTML += `
            <div class="card">
                <h5 class="card-header">
                    <div class="row">
                        <div class="col-3">
                            <div class="btn-group" role="group">
                                <button type="button" class="btn btn-outline-primary btn-sm" data-bs-toggle="modal" data-bs-target="#editBd_${remark.extId}"><i class="bi bi-pencil-square"></i></button>
                                <button id="${deleteButtonId}" type="button" class="btn btn-outline-danger btn-sm"><i class="bi bi-trash"></i></button>
                            </div>
                        </div>
                        <div class="col-9">
                        </div>
                    </div>
                </h5>
                <div class="card-body" style="text-align: left">
                    <p class="card-text">${formatText(remark.text)}</p>
                </div>
            </div>
            <div class="modal fade" id="editBd_${remark.extId}" data-bs-backdrop="static" data-bs-keyboard="true" tabindex="-1" aria-labelledby="staticBackdropLabel" aria-hidden="true">
                <div class="modal-dialog">
                    <div class="modal-content">
                    <div class="modal-header">
                        <h1 class="modal-title fs-5" id="staticBackdropLabel">Bemerkung bearbeiten</h1>
                        <button id="${editButtonId}_cancel2" type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                    </div>
                    <div class="modal-body">
                        <textarea class="form-control" id="${textareaId}" rows="2">${remark.text}</textarea>
                    </div>
                    <div class="modal-footer">
                        <button id="${editButtonId}_cancel" type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Abbrechen</button>
                        <button id="${editButtonId}" type="button" class="btn btn-outline-primary" data-bs-dismiss="modal">Speichern</button>
                    </div>
                    </div>
                </div>
            </div>
        `;
    });
    comment.remarks.forEach(function (remark: Remark) {
        var deleteButtonId = `${remark.extId}_deleteButton`;
        var editButtonId = `${remark.extId}Button`;
        var textareaId = `${remark.extId}Textarea`;
        document.getElementById(deleteButtonId).onclick = function () {
            socket.emit('remark_removed', retroId, participantId, comment.extId, remark.extId);
        };
        document.getElementById(editButtonId).addEventListener("click", function () {
            var newValue = (document.getElementById(textareaId) as HTMLTextAreaElement).value;
            socket.emit('remark_edited', retroId, participantId, comment.extId, remark.extId, newValue);
        });
        document.getElementById(editButtonId + "_cancel").addEventListener("click", function () {
            (document.getElementById(textareaId) as HTMLTextAreaElement).value = remark.text;
        });
        document.getElementById(editButtonId + "_cancel2").addEventListener("click", function () {
            (document.getElementById(textareaId) as HTMLTextAreaElement).value = remark.text;
        });
        document.getElementById(`editBd_${remark.extId}`).addEventListener('shown.bs.modal', function () {
            document.getElementById(textareaId).focus()
        });
    });
    return tmp;
}

function create_or_update(comment: Comment, type: string) {
    var cardId = `${type}_${comment.extId}`;
    var cardContentId = `${cardId}_content`;
    var cardCommentsId = `${cardId}_comments`;
    var deleteButtonId = `${cardId}_deleteButton`;
    var editButtonId = `${cardId}Button`;
    var textareaId = `${cardId}Textarea`;
    var thumbUpButtonId = `${cardId}_thumbUpButton`;
    var thumbDownButtonId = `${cardId}_thumbDownButton`;
    var thumbUpCounterId = `${cardId}_thumbUpCounter`;
    var thumbDownCounterId = `${cardId}_thumbDownCounter`;
    var addRemarkButtonId = `${cardId}_remarkButton`;
    var addRemarkTextareaId = `${cardId}_remarkTextarea`;
    var buttons = "";
    var modal = "";
    if (comment.canEdit()) {
        buttons = `
            <div class="btn-group" role="group">
                <button type="button" class="btn btn-outline-primary btn-sm" data-bs-toggle="modal" data-bs-target="#editBd_${comment.extId}"><i class="bi bi-pencil-square"></i></button>
                <button id="${deleteButtonId}" type="button" class="btn btn-outline-danger btn-sm"><i class="bi bi-trash"></i></button>
            </div>
            `
        modal = `<div class="modal fade" id="editBd_${comment.extId}" data-bs-backdrop="static" data-bs-keyboard="true" tabindex="-1" aria-labelledby="staticBackdropLabel" aria-hidden="true">
                    <div class="modal-dialog">
                        <div class="modal-content">
                        <div class="modal-header">
                            <h1 class="modal-title fs-5" id="staticBackdropLabel">Eintrag bearbeiten</h1>
                            <button id="${editButtonId}_cancel2" type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                        </div>
                        <div class="modal-body">
                            <textarea class="form-control" id="${textareaId}" rows="2">${comment.text}</textarea>
                        </div>
                        <div class="modal-footer">
                            <button id="${editButtonId}_cancel" type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Abbrechen</button>
                            <button id="${editButtonId}" type="button" class="btn btn-outline-primary" data-bs-dismiss="modal">Speichern</button>
                        </div>
                        </div>
                    </div>
                </div>`
    }
    var upButtonClass = "btn-outline-success"
    if (comment.own_vote == "up") {
        upButtonClass = "btn-success"
    }
    upButtonClass += " btn btn-sm"

    var downButtonClass = "btn-outline-success"
    if (comment.own_vote == "down") {
        downButtonClass = "btn-success"
    }
    downButtonClass += " btn btn-sm"

    var template = `
            <div id="${cardId}" class="card">
                <h5 class="card-header">
                    <div class="row">
                        <div class="col-4">
                            ${buttons}
                        </div>
                        <div class="col-2">
                            <button type="button" class="btn btn-outline-primary btn-sm" data-bs-toggle="modal" data-bs-target="#addRemarkBd_${comment.extId}">
                                <i class="bi bi-chat-left-text"></i>
                            </button>
                        </div>
                        <div class="col-6">
                            <div class="btn-group" role="group">
                                <button id="${thumbUpButtonId}" type="button" class="${upButtonClass}">
                                    <span id="${thumbUpCounterId}">${comment.up}</span>
                                    <i class="bi bi-hand-thumbs-up"></i>
                                </button>
                                <button id="${thumbDownButtonId}" type="button" class="${downButtonClass}">
                                    <span id="${thumbDownCounterId}">${comment.down}</span>
                                    <i class="bi bi-hand-thumbs-down"></i>
                                </button>
                            </div>
                        </div>
                    </div>
                </h5>
                <div class="card-body" style="text-align: left">
                <div id="${cardContentId}" class="card-text">
                </div>
                <div id="${cardCommentsId}">
                </div>
                </div>
            </div>
            <div class="modal fade" id="addRemarkBd_${comment.extId}" data-bs-backdrop="static" tabindex="-1" aria-labelledby="staticBackdropLabel" aria-hidden="true">
                <div class="modal-dialog">
                    <div class="modal-content">
                    <div class="modal-header">
                        <h1 class="modal-title fs-5" id="staticBackdropLabel">Bemerkung hinzufügen</h1>
                        <button id="${addRemarkButtonId}_cancel2" type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                    </div>
                    <div class="modal-body">
                        <textarea class="form-control" id="${addRemarkTextareaId}" rows="2"></textarea>
                    </div>
                    <div class="modal-footer">
                        <button id="${addRemarkButtonId}_cancel" type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Abbrechen</button>
                        <button id="${addRemarkButtonId}" type="button" class="btn btn-outline-primary" data-bs-dismiss="modal">Speichern</button>
                    </div>
                    </div>
                </div>
            </div>
          ${modal}
    `;

    var outputElement: HTMLDivElement = document.getElementById(cardId) as HTMLDivElement;
    if (outputElement == null) {
        var target = document.getElementById(type + 's');
        outputElement = document.createElement("div");
        outputElement.setAttribute("id", type + '_' + comment.extId);
        outputElement.setAttribute('class', "card comment");
        outputElement.innerHTML = template;
        target.append(outputElement);

        /*
         * render buttons only visible if the current user can edit the comment
         */
        if (comment.canEdit()) {
            document.getElementById(deleteButtonId).addEventListener("click", function () {
                socket.emit('comment_removed', retroId, participantId, comment.extId);
            });
            document.getElementById(editButtonId).addEventListener("click", function () {
                var newValue = (document.getElementById(textareaId) as HTMLTextAreaElement).value;
                socket.emit('comment_edited', retroId, participantId, comment.extId, newValue);
            });
            document.getElementById(editButtonId + "_cancel").addEventListener("click", function () {
                (document.getElementById(textareaId) as HTMLTextAreaElement).value = comment.text;
            });
            document.getElementById(editButtonId + "_cancel2").addEventListener("click", function () {
                (document.getElementById(textareaId) as HTMLTextAreaElement).value = comment.text;
            });
            document.getElementById(`editBd_${comment.extId}`).addEventListener('shown.bs.modal', function () {
                document.getElementById(textareaId).focus()
            });
        }
        document.getElementById(thumbUpButtonId).addEventListener("click", function () {
            socket.emit('thumb_up', retroId, participantId, comment.extId);

        });
        document.getElementById(thumbDownButtonId).addEventListener("click", function () {
            socket.emit('thumb_down', retroId, participantId, comment.extId);
        });
        document.getElementById(addRemarkButtonId).onclick = function () {
            const remarkTextarea = document.getElementById(addRemarkTextareaId)! as HTMLTextAreaElement;
            if (remarkTextarea.value.length > 0) {
                socket.emit('remark_added', retroId, participantId, comment.extId, remarkTextarea.value);
                remarkTextarea.value = "";
            }
        };
        document.getElementById(`addRemarkBd_${comment.extId}`).addEventListener('shown.bs.modal', function () {
            document.getElementById(addRemarkTextareaId).focus()
        });
    }
    document.getElementById(cardContentId).innerHTML = formatText(comment.text);
    document.getElementById(thumbUpButtonId).classList = upButtonClass;
    document.getElementById(thumbDownButtonId).classList = downButtonClass;
    document.getElementById(thumbUpCounterId).innerHTML = comment.up.toString();
    document.getElementById(thumbDownCounterId).innerHTML = comment.down.toString();
    displayRemarks(document.getElementById(cardCommentsId), comment);
}

function calc_time(seconds: number): string {
    var minuteString = Math.floor(seconds / 60).toString();
    if (minuteString.length == 1) {
        minuteString = "0" + minuteString;
    }
    var secondsString = (seconds % 60).toString();
    if (secondsString.length == 1) {
        secondsString = "0" + secondsString;
    }
    return minuteString + ":" + secondsString;
}

function update_retro(retro: Retro, own_participant_id: string) {
    console.log(retro);
    // render number of participants
    (document.getElementById('title') as HTMLParagraphElement).textContent = retro.title;
    (document.getElementById('numberOfParticipants') as HTMLParagraphElement).textContent = retro.participants.toString();
    (document.getElementById('numberOfReadyParticipants') as HTMLParagraphElement).textContent = retro.participants_ready.toString();
    (document.getElementById('timer') as HTMLDivElement).textContent = calc_time(Math.max(retro.remainingTime, 0));
    (document.getElementById('timer') as HTMLDivElement).setAttribute("val", retro.remainingTime.toString());
    (document.getElementById('averageMood') as HTMLSpanElement).textContent = retro.average_mood != null ? ": ⌀ " + retro.average_mood.toPrecision(2).toString() : "";
    var shareLink = window.location.href;
    var pos = shareLink.indexOf("/participant");
    shareLink = shareLink.substring(0, pos);
    (document.getElementById('shareLink') as HTMLInputElement).setAttribute("value", shareLink);
    // render all mood expressions
    retro.moods.forEach(function (value: number, key: string) {
        if (key == own_participant_id) {
            var moodInput: HTMLInputElement = document.getElementById('moodRange') as HTMLInputElement;
            moodInput.value = value.toString();
            (document.getElementById('moodValue') as HTMLDivElement).textContent = value.toString();
        }
        create_or_update_mood(value, key);
    });

    // render positive points
    retro.good.forEach(function (comment) {
        create_or_update(comment, "good");
    });
    retro.bad.forEach(function (comment) {
        create_or_update(comment, "bad");
    });
    retro.todo.forEach(function (comment) {
        create_or_update(comment, "todo");
    });
    var allComments: HTMLCollection = document.getElementsByClassName("comment");
    for (let index = 0; index < allComments.length; index++) {
        const element: HTMLDivElement = allComments.item(index) as HTMLDivElement;
        var tmp = element.id.split("_");
        var type = tmp[0];
        var id = tmp[1];
        var found = false;
        if (type == "good") {
            retro.good.forEach(function (c: Comment) {
                if (c.extId == id) {
                    found = true;
                }
            })
        }
        if (type == "bad") {
            retro.bad.forEach(function (c: Comment) {
                if (c.extId == id) {
                    found = true;
                }
            })
        }
        if (type == "todo") {
            retro.todo.forEach(function (c: Comment) {
                if (c.extId == id) {
                    found = true;
                }
            })
        }
        if (!found) {
            var toDelete = document.getElementById(type + "_" + id);
            if (toDelete) {
                toDelete.remove();
            }
        }
    }

    const readyButton = document.getElementById('ReadyButton')! as HTMLButtonElement;
    if (retro.own_readiness) {
        readyButton.classList.remove("btn-outline-primary");
        readyButton.classList.add("btn-primary");
    } else {
        readyButton.classList.remove("btn-primary");
        readyButton.classList.add("btn-outline-primary");
    }

    const startButton = document.getElementById('startButton')! as HTMLButtonElement;
    if (retro.canStart) {
        startButton.style.visibility = "visible"
    } else {
        // only remove button once...
        if (startButton != null) {
            startButton.remove();
        }
    }
}

export function init_retro(_retroId: string, _participantId: string) {
    retroId = _retroId;
    participantId = _participantId;

    socket = io(window.location.host, {
        query: {
            "retroId": retroId
        }
    });
    document.onkeydown = function (ev: KeyboardEvent) {
        //@ts-ignore
        var nodeName: string = ev.target.nodeName;
        //@ts-ignore
        var targetId: string = ev.target.id;
        if (nodeName == "TEXTAREA" && ev.altKey) {
            ev.stopPropagation();
            ev.preventDefault();
            return false;
        }
    }
    document.onkeyup = function (ev: KeyboardEvent) {
        //@ts-ignore
        var nodeName: string = ev.target.nodeName;
        //@ts-ignore
        var targetId: string = ev.target.id;
        switch (nodeName) {
            case "TEXTAREA":
                switch (ev.key) {
                    case "Enter":
                        if (ev.altKey) {
                            ev.stopPropagation();
                            ev.preventDefault();
                            var buttonId = targetId.replace("Textarea", "Button");
                            document.getElementById(buttonId).click();
                        }
                        break;
                    default:
                        break;
                }
                break;

            default:
                switch (ev.key) {
                    case "r":
                        ev.preventDefault();
                        document.getElementById("ReadyButton").click();
                        break;
                    case "+":
                        ev.preventDefault();
                        socket.emit('mood_change', retroId, participantId, Number.parseInt(rangeInput.value) + 1);
                        break;
                    case "-":
                        ev.preventDefault();
                        socket.emit('mood_change', retroId, participantId, Number.parseInt(rangeInput.value) - 1);
                        break;
                    case "e":
                        ev.preventDefault();
                        document.getElementById("exportButton").click();
                        break;
                    case "g":
                        ev.preventDefault();
                        (new Modal("#createGoodModal", {})).toggle();
                        break;
                    case "h":
                        ev.preventDefault();
                        (new Modal("#helpBackdrop", {})).toggle();
                        break;
                    case "s":
                        ev.preventDefault();
                        (new Modal("#createBadModal", {})).toggle();
                        break;
                    case "t":
                        ev.preventDefault();
                        (new Modal("#createTodoModal", {})).toggle();
                        break;
                    default:
                        break;
                }
                break;
        }
    }
    const darkModeButton = document.getElementById('darkmode')! as HTMLButtonElement;
    darkModeButton.addEventListener('click', function (this: HTMLButtonElement) {
        if (this.firstElementChild.className.indexOf("bi-moon-stars") >= 0) {
            this.firstElementChild.className = "bi, bi-sun";
            document.getElementsByTagName("html")[0].setAttribute("data-bs-theme", "dark")
        } else if (this.firstElementChild.className.indexOf("bi-sun") >= 0) {
            this.firstElementChild.className = "bi, bi-moon-stars";
            document.getElementsByTagName("html")[0].setAttribute("data-bs-theme", "light")
        }
    });

    const exportButton = document.getElementById('exportButton')! as HTMLButtonElement;
    exportButton.addEventListener('click', function (this: HTMLButtonElement) {
        function showComments(comments: Comment[]): string {
            var exportText = ``;
            if (comments.length > 0) {
                exportText = `<ul>`;
                for (let index = 0; index < comments.length; index++) {
                    const comment = comments[index];
                    exportText += `<li>${formatText(comment.text)} (${comment.up} 👍/ ${comment.down} 👎)`;
                    if (comment.remarks.length > 0) {
                        exportText += `<ul>`;
                        for (let remarkIndex = 0; remarkIndex < comment.remarks.length; remarkIndex++) {
                            const remark = comment.remarks[remarkIndex];
                            exportText += `<li>${formatText(remark.text)}</li>`
                        }
                        exportText += `</ul>`;
                    }
                    exportText += `</li>`
                }
                exportText += `</ul>`;
            } else {
                exportText = "Es wurden keine Punkte eingebracht."
            }
            return exportText;
        }
        const exportDiv = document.getElementById("exportDivId")! as HTMLDivElement;
        var exportText = `<h1>Zusammenfassung für '${retro.title}'</h1>`;
        exportText += `<h2>Gut gelaufen</h2>`;
        exportText += showComments(retro.good);
        exportText += `<h2>Schlecht gelaufen</h2>`;
        exportText += showComments(retro.bad);
        exportText += `<h2>Todos</h2>`;
        exportText += showComments(retro.todo);
        exportText += `<h2>Teamstimmung</h2>`;
        exportText += `<div>`;
        if (retro.moods.size > 0) {
            var sum = 0;
            var values = "";
            retro.moods.forEach(function name(value: number) {
                sum += value;
            })
            var moods: number[] = Array.from(retro.moods.values());
            exportText += `Durchschnittliche Stimmung: ${sum / retro.moods.size} (Einzelne Werte: ${moods.join(", ")})`;
        } else {
            exportText += `Durchschnittliche Stimmung kann aufgrund fehlender Werte nicht berechnet werden`;
        }
        exportText += `</div>`;
        exportDiv.innerHTML = exportText;
        JSON.stringify(retro);
    })

    // handle positiv button clicks to submit stuff positivButton
    const positivButton = document.getElementById('positivButton')! as HTMLButtonElement;
    positivButton.addEventListener('click', function (this: HTMLButtonElement) {
        const positivTextarea = document.getElementById("positivTextarea")! as HTMLTextAreaElement;
        if (positivTextarea.value.length > 0) {
            socket.emit('positiv_added', retroId, participantId, positivTextarea.value);
            positivTextarea.value = "";
        }
    })
    document.getElementById("createGoodModal").addEventListener('shown.bs.modal', function () {
        document.getElementById("positivTextarea").focus()
    });
    document.getElementById("createBadModal").addEventListener('shown.bs.modal', function () {
        document.getElementById("negativTextarea").focus()
    });
    document.getElementById("createTodoModal").addEventListener('shown.bs.modal', function () {
        document.getElementById("todoTextarea").focus()
    });

    const negativButton = document.getElementById('negativButton')! as HTMLButtonElement;
    negativButton.addEventListener('click', function (this: HTMLButtonElement) {
        const negativTextarea = document.getElementById("negativTextarea")! as HTMLTextAreaElement;
        if (negativTextarea.value.length > 0) {
            socket.emit('negativ_added', retroId, participantId, negativTextarea.value);
            negativTextarea.value = "";
        }
    })

    const todoButton = document.getElementById('todoButton')! as HTMLButtonElement;
    todoButton.addEventListener('click', function (this: HTMLButtonElement) {
        const todoTextarea = document.getElementById("todoTextarea")! as HTMLTextAreaElement;
        if (todoTextarea.value.length > 0) {
            socket.emit('todo_added', retroId, participantId, todoTextarea.value);
            todoTextarea.value = "";
        }
    })

    const readyButton = document.getElementById('ReadyButton')! as HTMLButtonElement;
    readyButton.onclick = function (this: HTMLButtonElement) {
        if (readyButton.classList.contains("btn-outline-primary")) {
            readyButton.classList.remove("btn-outline-primary");
            readyButton.classList.add("btn-primary");
            socket.emit('participant_ready', retroId, participantId);
        } else {
            readyButton.classList.remove("btn-primary");
            readyButton.classList.add("btn-outline-primary");
            socket.emit('participant_not_ready', retroId, participantId);
        }
    };

    const startButton = document.getElementById('startButton')! as HTMLButtonElement;
    startButton.onclick = function (this: HTMLButtonElement) {
        socket.emit('start_retro', retroId, participantId);
        retro.started = true;
    };

    // handle the mood slider
    const rangeInput = document.getElementById('moodRange')! as HTMLInputElement;
    const rangeOutput = document.getElementById('moodValue')!;
    rangeOutput.textContent = rangeInput.value;
    rangeInput.addEventListener('input', function (this: HTMLInputElement) {
        rangeOutput.textContent = this.value;
        socket.emit('mood_change', retroId, participantId, Number.parseInt(this.value));
    });

    socket.on('connected', function () {
        socket.emit('request_data', retroId, participantId);
    });

    socket.on('transmit_retro', function (data) {
        retro = new Retro(JSON.parse(data));
        update_retro(retro, participantId);
    });
    socket.on('retro_updated', function () {
        socket.emit('get_retro_for', retroId, participantId);
    });
    startTimer();
}

function startTimer() {
    setInterval(function () {
        if (retro.started) {
            var old = Number((document.getElementById('timer') as HTMLDivElement).getAttribute("val"));
            var remaining = Math.max(old - 1, 0);
            (document.getElementById('timer') as HTMLDivElement).setAttribute("val", remaining.toString());
            (document.getElementById('timer') as HTMLDivElement).textContent = calc_time(remaining);
        }
    }, 1000)
}

export function init_starter(url: string) {
    const link = document.getElementById('starter')! as HTMLLinkElement;
    link.addEventListener("click", function () {
        const duration_input = document.getElementById('duration')! as HTMLInputElement;
        const duration: number = Number(duration_input.value);
        const title_input = document.getElementById('title')! as HTMLInputElement;
        const title = encodeURIComponent(title_input.value);
        const link = document.getElementById('starter')! as HTMLLinkElement;
        link.href = url + "?duration=" + (duration * 60) + "&title=" + title;
        return false;
    });
}
