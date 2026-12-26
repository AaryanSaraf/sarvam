"""Sarvam Prism: typed questions about some data, answered with probabilities.

It writes no text, so there's no reply to run out of tokens or to misread. Any number of
questions can share one call, and the data is only paid for once.
"""

from server.sarvam import PATIENT, client, explained


def decide(
    state: dict, yes_or_no: dict[str, str], pick: tuple[str, dict[str, str]] | None = None
) -> tuple[dict[str, float], tuple[str, float] | None]:
    """How likely each yes is, and the likeliest of the options in `pick` with its chance.

    What people say belongs in `state`, never in a question.
    """
    questions: dict[str, dict] = {
        name: {"type": "noul", "instructions": question} for name, question in yes_or_no.items()
    }
    if pick:
        questions["pick"] = {"type": "choice", "instructions": pick[0], "criteria": pick[1]}
    with explained():
        answers = (
            client()
            .decisions.create(model="sarvam-prism", state=state, questions=questions, request_options=PATIENT)
            .answers
        )
    picked = answers.pop("pick", None)
    return (
        {name: answer.noul for name, answer in answers.items()},
        (picked.choice, picked.probabilities[picked.choice]) if picked else None,
    )
