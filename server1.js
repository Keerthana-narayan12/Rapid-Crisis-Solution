require('dotenv').config();
const express = require("express");
const cors = require("cors");
const admin = require("firebase-admin");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");
const fs = require("fs");
const { GoogleGenerativeAI } = require("@google/generative-ai");

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

/* 🤖 Gemini AI Setup */
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

/* 🔑 Firebase Setup */
let db;
try {
    const keyPath = path.join(__dirname, "serviceAccountKey.json");
    if (fs.existsSync(keyPath)) {
        const serviceAccount = require(keyPath);
        admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
        db = admin.firestore();
        console.log("✅ Firebase connected: crisis-872b2");
    }
} catch (error) {
    console.error("🔥 Firebase Error:", error.message);
}

/* ✨ Gemini Decision Engine */
async function getGeminiDecision(alert) {
    const prompt = `
    You are an Emergency Response AI for a hospitality venue.
    Analyze this alert: ${JSON.stringify(alert)}
    
    Provide a JSON response with these exact keys:
    {
      "action": "clear steps for staff",
      "authority": "who to contact",
      "urgency": "CRITICAL, HIGH, or MEDIUM",
      "eta": "arrival time of responders",
      "safety_tip": "one-sentence instruction for guests"
    }`;

    try {
        const result = await model.generateContent(prompt);
        const text = result.response.text();
        const cleanJson = text.replace(/```json|```/g, "").trim();
        return JSON.parse(cleanJson);
    } catch (error) {
        console.error("Gemini Error:", error);
        return { action: "Standard Evacuation", authority: "Emergency Services", urgency: "HIGH", eta: "5-10m", safety_tip: "Stay calm." };
    }
}

/* 🚨 Alert Endpoint */
app.post("/alert", async (req, res) => {
    try {
        const alert = req.body;
        const aiDecision = await getGeminiDecision(alert);

        const finalAlert = {
            ...alert,
            aiDecision,
            timestamp: new Date()
        };

        if (db) await db.collection("alerts").add(finalAlert);
        io.emit("new-alert", finalAlert);

        res.json({ success: true, data: finalAlert });
    } catch (err) {
        res.status(500).send("Error");
    }
});

server.listen(5000, () => console.log("🚀 Server running at http://localhost:5000"));