import { MongoClient } from "mongodb";
import type { Schedule, Talk } from "../tools/shared.js";

const uri = process.env.MONGODB_URI;
if (!uri) throw new Error("MONGODB_URI is not set in .env");

// One client for the whole app; the driver pools connections.
export const client = new MongoClient(uri, { appName: "conference-concierge" });
export const db = client.db("conf");
export const sessions = db.collection<Talk>("sessions");
export const schedules = db.collection<Schedule>("schedules");
