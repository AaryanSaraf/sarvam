"""Sarvam Prism: typed questions about some data, answered with probabilities.

It writes no text, so there's no reply to run out of tokens or to misread. Any number of
questions can share one call, and the data is only paid for once.
"""

from server.sarvam import PATIENT, client, explained, spending

Pick = tuple[str, dict[str, str]]
"""A question, and what each of its options means."""


def decide(
    state: dict, yes_or_no: dict[str, str], pick: Pick | None = None
) -> tuple[dict[str, float], tuple[str, float] | None]:
    """How likely each yes is, and the likeliest of the options in `pick` with its chance.

    What people say belongs in `state`, never in a question.
    """
    chance, picked = decide_several(state, yes_or_no, {"pick": pick} if pick else {})
    return chance, picked.get("pick")


def decide_several(
    state: dict, yes_or_no: dict[str, str], picks: dict[str, Pick]
) -> tuple[dict[str, float], dict[str, tuple[str, float]]]:
    questions: dict[str, dict] = {
        name: {"type": "noul", "instructions": question} for name, question in yes_or_no.items()
    }
    for name, (question, options) in picks.items():
        questions[name] = {"type": "choice", "instructions": question, "criteria": options}
    with explained():
        reply = client().decisions.create(
            model="sarvam-prism", state=state, questions=questions, request_options=PATIENT
        )
    spending.add(reply.usage.input_tokens * spending.PRISM_TOKEN)
    answers = reply.answers
    picked = {name: answers.pop(name) for name in picks}
    return (
        {name: answer.noul for name, answer in answers.items()},
        {name: (answer.choice, answer.probabilities[answer.choice]) for name, answer in picked.items()},
    )
