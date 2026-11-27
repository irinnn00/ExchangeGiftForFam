


import { initializeApp } from
"https://www.gstatic.com/firebasejs/11.0.0/firebase-app.js";

import {
    getDatabase,
    ref,
    onValue,
    runTransaction
} from "https://www.gstatic.com/firebasejs/11.0.0/firebase-database.js";

import {
    getAuth,
    signInAnonymously
} from "https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js";


const firebaseConfig = {
  apiKey: "AIzaSyB93cPwPiS0OquWPAum4h7Fc0n77thgKb0",
  authDomain: "exchangegift-4da5a.firebaseapp.com",
  databaseURL: "https://exchangegift-4da5a-default-rtdb.firebaseio.com",
  projectId: "exchangegift-4da5a",
  storageBucket: "exchangegift-4da5a.firebasestorage.app",
  messagingSenderId: "196493696230",
  appId: "1:196493696230:web:1900a80c680f9ddf31af27",
  measurementId: "G-ZYXHBK1L3V"
  
};



// 2. CONNECT TO FIREBASE

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
const auth = getAuth(app);

const gameRef = ref(db, "giftWheel/game");

const canvas = document.getElementById("wheel");
const ctx = canvas.getContext("2d");

let members = [];
let picked = {};
let rotation = 0;
let spinning = false;
let connected = false;

const colors = [
    "#ff6384",
    "#36a2eb",
    "#ffcd56",
    "#4bc0c0",
    "#9966ff",
    "#ff9f40",
    "#e78ac3",
    "#80b1d3"
];


// 3. SIGN IN AND LOAD GAME

async function startGame() {
    try {
        await signInAnonymously(auth);

        await runTransaction(gameRef, current => {
            if (current === null) {
                return {
                    remaining: [],
                    picked: {}
                };
            }
            return current;
        });

        connected = true;

        document.getElementById("connection").textContent =
            "🟢 Connected - Shared Game";

        document.getElementById("connection").style.background =
            "#d4edda";

        listenToGame();

    } catch (error) {
        console.error(error);

        document.getElementById("connection").textContent =
            "🔴 Connection error: " + error.message;
    }
}



// 4. REAL-TIME DATABASE LISTENER

function listenToGame() {
    onValue(gameRef, (snapshot) => {
        const data = snapshot.val();

        members = data?.remaining || [];
        picked = data?.picked || {};

        updateLists();

        if (!spinning) {
            drawWheel(members);
        }
    }, (error) => {
        console.error("Database listener error:", error);

        document.getElementById("connection").textContent =
            "Database error: " + error.message;
    });
}



async function addMember() {
    if (!connected || spinning) {
        alert("Please wait for the game to connect.");
        return;
    }

    const input = document.getElementById("memberInput");
    const name = input.value.trim();

    if (!name) {
        alert("Please enter a member name.");
        return;
    }

    try {
        const result = await runTransaction(gameRef, current => {

            // Initialize the game if the database is empty
            const game = current || {
                remaining: [],
                picked: {}
            };

            const remaining = Array.isArray(game.remaining)
                ? game.remaining : [];

            const selected = game.picked || {};

            // Check duplicate names
            const alreadyExists =
                remaining.some(m =>
                    typeof m === "string" &&
                    m.toLowerCase() === name.toLowerCase()
                ) ||
                Object.values(selected).some(p =>
                    p.name &&
                    p.name.toLowerCase() === name.toLowerCase()
                );

            // Stop if name already exists
            if (alreadyExists) {
                return;
            }

            // Save the new member
            return {
                ...game,
                remaining: [...remaining, name]
            };
        });

        if (!result.committed) {
            const data = result.snapshot.val();

            if (data) {
                alert("This member is already registered.");
            } else {
                alert("Could not save member. Please check Firebase.");
            }

            return;
        }

        input.value = "";

    } catch (error) {
        console.error("Add member error:", error);

        alert("Firebase error: " + error.message);
    }
}




// 6. DRAW THE WHEEL

function drawWheel(list) {
    const center = 250;
    const radius = 235;

    ctx.clearRect(0, 0, 500, 500);

    if (!list.length) {
        ctx.beginPath();
        ctx.arc(center, center, radius, 0, Math.PI * 2);
        ctx.fillStyle = "#eee";
        ctx.fill();

        ctx.fillStyle = "#555";
        ctx.font = "bold 24px Arial";
        ctx.textAlign = "center";
        ctx.fillText("No Members", center, center);
        return;
    }

    const segment = (Math.PI * 2) / list.length;

    list.forEach((name, i) => {
        const start = -Math.PI / 2 + i * segment;
        const end = start + segment;

        ctx.beginPath();
        ctx.moveTo(center, center);
        ctx.arc(center, center, radius, start, end);
        ctx.closePath();

        ctx.fillStyle = colors[i % colors.length];
        ctx.fill();

        ctx.strokeStyle = "white";
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.save();
        ctx.translate(center, center);
        ctx.rotate(start + segment / 2);

        ctx.fillStyle = "white";
        ctx.font = "bold 15px Arial";
        ctx.textAlign = "right";

        ctx.fillText(name, radius - 18, 5, 170);

        ctx.restore();
    });
}


// 7. SPIN AND PICK A MEMBER

async function spinWheel() {
    if (!connected || spinning) return;

    const spinner = document.getElementById("spinnerName")
        .value.trim();

    if (!spinner) {
        alert("Please enter your name first!");
        return;
    }

    if (members.length === 0) {
        alert("No remaining members!");
        return;
    }

    if (!confirm("Ready to spin the wheel?")) return;

    spinning = true;

    const spinButton = document.getElementById("spinButton");
    spinButton.disabled = true;

    const spinId = crypto.randomUUID();

    let wheelAtCommit = [];
    let winnerIndex = -1;

    try {
        const result = await runTransaction(gameRef, current => {
            if (!current) return;

            const remaining = current.remaining || [];
            const oldPicked = current.picked || {};

            if (oldPicked[spinId]) return current;
            if (remaining.length === 0) return;

            // Select a random remaining member
            wheelAtCommit = [...remaining];

            winnerIndex = Math.floor(
                Math.random() * remaining.length
            );

            const winner = remaining[winnerIndex];

            return {
                ...current,

                remaining: remaining.filter(
                    (_, index) => index !== winnerIndex
                ),

                picked: {
                    ...oldPicked,
                    [spinId]: {
                        name: winner,
                        by: spinner,
                        time: Date.now()
                    }
                }
            };
        });

        const savedPick = result.snapshot.val()?.picked?.[spinId];

        if (!result.committed || !savedPick) {
            document.getElementById("result").textContent =
                "No members are available!";
            return;
        }

        // Animate the wheel using the committed selection
        drawWheel(wheelAtCommit);

        const segment = 360 / wheelAtCommit.length;

        const target = (
            360 - ((winnerIndex + 0.5) * segment)
        ) % 360;

        const current = rotation % 360;
        const extra = (target - current + 360) % 360;

        const startRotation = rotation;
        const totalRotation = 360 * 5 + extra;

        const duration = 4000;
        const startTime = performance.now();

        await new Promise(resolve => {

            function animate(now) {
                const progress = Math.min(
                    (now - startTime) / duration, 1
                );

                const ease = 1 - Math.pow(1 - progress, 4);

                const currentRotation =
                    startRotation + totalRotation * ease;

                canvas.style.transform =
                    `rotate(${currentRotation}deg)`;

                if (progress < 1) {
                    requestAnimationFrame(animate);
                } else {
                    rotation = currentRotation % 360;
                    resolve();
                }
            }

            requestAnimationFrame(animate);
        });

        document.getElementById("result").textContent =
            "🎉 " + savedPick.name +
            " will receive a gift from " + spinner + "!";

        drawWheel(members);

    } catch (error) {
        console.error(error);

        document.getElementById("result").textContent =
            "Something went wrong. Please try again.";

    } finally {
        spinning = false;
        spinButton.disabled = false;
    }
}


// 8. UPDATE MEMBER LISTS

function updateLists() {
    const memberList = document.getElementById("memberList");
    const pickedList = document.getElementById("pickedList");

    memberList.innerHTML = "";
    pickedList.innerHTML = "";

    members.forEach(name => {
        const li = document.createElement("li");
        li.textContent = name;
        memberList.appendChild(li);
    });

    Object.values(picked).forEach(item => {
        const li = document.createElement("li");
        li.textContent =
            "🎁 " + item.name + " — Picked by " + item.by;

        pickedList.appendChild(li);
    });

    if (members.length === 0) {
        memberList.innerHTML = "<li>No remaining members</li>";
    }

    if (Object.keys(picked).length === 0) {
        pickedList.innerHTML = "<li>No one picked yet</li>";
    }
}


// 9. RESET GAME

async function resetGame() {
    if (!connected || spinning) return;

    const answer = prompt(
        "Enter the reset password to restart the game:"
    );

    if (answer !== "CHANGE_THIS_PASSWORD") {
        alert("Incorrect password!");
        return;
    }

    if (!confirm("Reset all members and results?")) return;

    try {
        const result = await runTransaction(gameRef, current => {
            if (!current) return current;

            return {
                remaining: [],
                picked: {}
            };
        });

        if (result.committed) {
            rotation = 0;
            canvas.style.transform = "rotate(0deg)";

            document.getElementById("result").textContent =
                "Waiting for a spin...";
        }

    } catch (error) {
        alert("Reset failed: " + error.message);
    }
}


// 10. BUTTON EVENTS

document.getElementById("addButton")
    .addEventListener("click", addMember);

document.getElementById("spinButton")
    .addEventListener("click", spinWheel);

document.getElementById("resetButton")
    .addEventListener("click", resetGame);

document.getElementById("memberInput")
    .addEventListener("keydown", event => {
        if (event.key === "Enter") addMember();
    });


// START WEBSITE

drawWheel([]);
startGame();
