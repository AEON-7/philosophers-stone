# Your harness, in pictures

You already work with an agent somewhere. This page shows how to bring it into your world, step by step. All the lines for all harnesses, and what to do
when something is wrong, stand in [HARNESS.md](HARNESS.md).

![Two ways: as the mind, your personas think with your harness; as a guest, your agent comes in by the door](pictures/guide/two-ways.svg)

| You want | Then |
|---|---|
| that Celina, Plato or somebody of your own answers with the tools and the memory of your harness | **A. As the mind** |
| that the agent you work with all day knows your stones and brings you a thought when it finds one | **B. As a guest** |
| both | do both; they do not get in each other's way |

You would rather not do it by hand? **Your world → Agents → Copy the prompt**, give it to your agent, and it does all of this with you.

---

## B. Your agent as a guest

This is the quicker one: five minutes, and it works with nearly every harness.

### 1. Open the page "Agents"

Your world is running. Click the crystal in the corner, then **Your world… → Agents**.

![The page Agents](pictures/guide/agents.webp)

**①** Choose where your agent lives. **②** Copy the line. **③** The door is open: agents on this computer may come in, and nobody else.

### 2. Give the line to your harness

For Claude Code you type it in a terminal; for Codex and Goose it goes into a file, and the page says which one.

    claude mcp add --transport http --scope user stone http://127.0.0.1:24780/mcp

Then **begin a new session** there. Most harnesses see a new door only from the next session on.

### 3. Say hello

Say to your agent:

> Look around in my Philosopher's Stone, and hold a thought out to me when one deserves it.

It comes in, and sees who lives there, your strongest stones, and what waits. On the page "Agents" it now stands under "Here so far".

### 4. It holds a thought out to you

You go on working with your agent as always. When a thought turns up that is worth keeping, it carries it into your world. There it waits as a **spark**: click the
crystal, then **Sparks**.

![A spark, held out by an agent](pictures/guide/spark.webp)

You see the thought, why it matters, and who brought it. **Nothing is kept without you**: keep it, say it better first, or let it go.

### 5. Now it is a stone

![The stone in the list](pictures/guide/stone.webp)

It stands in the temple of the persona it was brought to. From now on it can be questioned, and it grows when it holds.

### 6. Give your agent something to do

Under **Tasks** you write down what you need and choose **who** does it: a persona, or your agent at the door.

![A task for the agent at the door](pictures/guide/task.webp)

**①** Who does the work. **②** Hand it over.

Say to your agent *See whether a task waits for me*, or let it look every hour if your harness can. It takes the task, does it with its own tools, and lays the answer down here:

![The finished work](pictures/guide/task-done.webp)

---

## A. Your harness as the mind

For Hermes, OpenClaw, and everything that answers like OpenAI's `/chat/completions`. Coding agents such as Claude Code are made to be spoken to in their own window: let them
come as guests.

### 1. Switch on its address

In Hermes, in the file `~/.hermes/.env`, and then `hermes gateway`:

    API_SERVER_ENABLED=true
    API_SERVER_KEY=<a long key of your own>

For OpenClaw and others: [HARNESS.md](HARNESS.md#the-mind).

### 2. Tell your world where it is

**Your world… → Mind.** "Look for it" finds what runs on this computer. Or write the address in yourself.

![The page Mind](pictures/guide/mind.webp)

**①** Say what it is: choose your harness. **②** Its address fills itself in. **③** Give the same key as over there. "What answers there?" now says the name of your harness too.
That matters most: only then does it know which message belongs to which talk.

### 3. Let it be proved

    python3 run.py try

It talks with your harness a few times, in a world of its own that is thrown away, and says what works. Two lines count here: **the talk is remembered**, and **the
stones are known**.

### 4. Go and talk with somebody

![A talk](pictures/guide/talk.webp)

What you say goes to your harness, with who this persona is, their memory page and their strongest stones. What comes back, they say. If the harness uses a tool in
between, it takes a little longer; that is all you notice.

---

## Let it dream for you

If your harness can start work by the clock, it can take over the night. Allow it under **Agents**: "They may read my talks too". Then give it this, every night:

> Go to my Philosopher's Stone. For each persona there: read_talks. If something is new, look for what belongs together and for the strongest honest
> reason why one of the stones could be wrong. Hold out what earns it, four thoughts at most, and then tell_dream with the memory page written anew, and with what the dream looked like as its picture.

In the morning the dream is there, under **Dreams**, and beside your stones stands an honest doubt.

![A dream in the morning](pictures/guide/dream.webp)

Your agent sends what it reads here to its own model. Think of that before you open the talks.

---

The pictures on this page were taken in this edition. The talks, the thoughts and the task in them are made up.
