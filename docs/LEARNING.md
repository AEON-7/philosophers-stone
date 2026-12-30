# Learning from what went wrong

Sometimes an answer goes wrong: it runs in circles, says the same twice, or you say "that is not what I asked". Your personas can learn from it. All of it is
off until you switch it on, and nothing is learned without you.

    [dream]
    learn = true         # at night, look again at answers that went wrong
    recall = true        # in a talk, look up what the two of you have said before

## Lessons

**What is noticed.** At night, after the dreams, plain rules look through the answers since the last time. No model is asked for that.

| | |
|---|---|
| you said that it was wrong | "That is wrong", "That is not what I asked", in English, German, French, Spanish, Italian, Portuguese and Dutch |
| you said that it had been said already | "You already said that" |
| it went round in circles | the same lines or sentences over and over |
| something slipped out that was not meant for you | marks that belong between a program and a model |
| it came in another language | than yours, without your asking for it |
| the same answer came twice | to another question |

Short and plain words of yours count; in a long sentence the same words may be a part of your argument, and count only together with a second sign.

**What is done about it.** At most three answers a night. The persona sees the old answer and what was wrong with it, writes a better one, and says in one sentence what it will do from now on. The same
rules look at the new answer. Then the model compares the two, twice, the second time in changed places, without being told which is which. Only if the new one wins both times is the lesson held out to you. That is three questions to your model for
each, and none on a night when nothing went wrong.

**What you decide.** Under **The work → Lessons** you see the sentence, and how it came to it.

- **Take it in:** from then on that persona is given the sentence in every talk. The newest six are given; older ones stay in the list.
- **In my words:** say it better first.
- **Not so:** it goes, with the answers in it, and does not come again.
- **Teach them something yourself:** a sentence of yours, without a fault before it.

**Does it help?** With each lesson it is counted how often the same fault came before and after. Below thirty answers it says that these are too few. A lesson after which the fault comes just as often is taken
out of the talks by itself, and rests. This is a count, no proof: you and your questions change as well.

**Tried** in December 2026 with one large model and ten made-up talks: nine lessons were held out. In the tenth the answer had been right and the person wrong, and no lesson came of it. Of the nine, six were good and
three beside the point or vague; after that the question to the model was made plainer. We have not tried it with a small model yet.

**Its limits.** A small model may prefer the worse answer, and the rules see only what can be seen from the outside: that a fact is wrong, only you can say. The model itself is not changed or trained. A
lesson is a sentence, and you can read, change and take out every one.

Only talks from the moment on in which you switch it on are looked at. Gatherings of several are not looked at.

## Earlier talks

With `recall = true`, a persona is given up to three passages from your earlier talks with them when these share the rare words of what you say now, and the day on which it was said. A talk that was linked to
it in the memory graph ([LIBRARY.md](LIBRARY.md)) may come along. By default this is counted on your computer and asks no model anything.

With [Docker semantic search](DOCKER.md#semantic-search) **and** `STONE_SEMANTIC_RECALL=1`, the world can fill any remaining
places with passages about the same idea in different words. The local embedding service sees the search question (which may include your
preceding message) and candidate excerpts, not attached files. Turning `recall` off stops both kinds of earlier-talk retrieval.

- Only their own talks with you: what you said to somebody else stays there.
- The passages go to the same model as the talk itself, and take at most an eighth of `[ai] memory_chars`.
- If a harness that keeps the talks itself answers there, it may do the same already. Then you do not need it twice.

## Where it lies

`data/lessons/<id>.json`, plain files: the persona, the kind of fault, your words, both answers, the lesson, and what you decided. They are in your [backups](BACKUP.md) and in nothing that you share.

## For agents

`GET /x/lessons`, `POST /x/lessons`, `/x/lessons/look` and `/x/lessons/<id>` are in [API.md](API.md). Never take a lesson in for the person; hold it out to them.
