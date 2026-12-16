targets = [199665902416, 155328645815, 373123382618]
start = 199665098616
cases = [
    (start, target, 1, None, w, model)
    for target in targets
    for w, model in [
        (0, "linear"),
        (0.5, "linear"),
        (0.5, "exp"),
        (-0.5, "linear"),
        (-0.5, "exp"),
    ]
]

# Replace only the request's closure set on the same pinned graph.
cycle = (178003073716, 178003073516)
cases.extend([(*cycle, 2, closed, 0, "linear") for closed in (None, cycle)])
