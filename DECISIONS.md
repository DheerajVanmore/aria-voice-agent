# DECISIONS.md

## Who uses this

**Customer needs:**

Customers want to check their order status, cancel orders that can be canceled and get help with product or order issues. They prefer to talk to Aria of waiting for support.

**Manager needs:**

Managers need to manage Aria’s settings, review call history, access transcripts, view tool logs and track which calls were resolved and which need follow-up.

## Three decisions

1. I chose **Vapi of building the voice system from scratch** because handling speech recognition, audio streams and real-time conversations on my own would take a lot of time and effort. Using Vapi lets me focus on the logic and not the low-level audio work.

2. I chose **Supabase PostgreSQL of MongoDB** because the data I work with is mostly structured. Things like orders, calls, transcripts and tool logs are all connected. PostgreSQL handles relationships well. Makes querying easier.

3. I chose ** validation instead of trusting the AI** because AI can make mistakes. When it comes to actions like order cancellation, I don’t want to rely on what the AI says. The backend checks all conditions before allowing anything to happen.

## One thing AI got wrong

**What happened:**

Aria would sometimes sound confident and say an action was done, even though it wasn’t actually completed.

**How I noticed:**

I compared Aria’s responses with the real order status in the database. The two didn’t match.

**How it was fixed:**

I made the backend handle the check before Aria confirms anything. Now Aria waits for the tool to respond and gets a result before saying anything is done.

## 50 calls at once

**What breaks first and why:**

The backend or database would probably be the first to break. When many calls happen at once, all of them can trigger order checks, tool requests and transcript saving at the time. That puts a lot of load on the system.

Vapi also has its limits on how many calls it can handle at once. I haven’t tested 50 calls yet. So I can’t say for sure the system can handle that. Proper load testing is needed before making that claim.