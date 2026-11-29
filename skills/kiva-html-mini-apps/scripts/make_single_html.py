#!/usr/bin/env python3
"""Copy the Country Atlas starter into one editable index.html."""

import argparse
from pathlib import Path


def replace_once(text, original, replacement):
    if text.count(original) != 1:
        raise ValueError(f"Expected exactly one starter reference to {original!r}")
    return text.replace(original, replacement)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path, help="Destination for the new index.html")
    directory = parser.parse_args().directory
    assets = Path(__file__).resolve().parents[1] / "assets" / "country-atlas"
    page = (assets / "index.html").read_text(encoding="utf-8")
    theme = (assets / "brand.css").read_text(encoding="utf-8")
    layout = (assets / "layout.js").read_text(encoding="utf-8")
    sibling = '          <a href="./capitals.html">Capital cards</a>\n'
    layout = replace_once(layout, sibling, "")
    if "</script" in layout.lower() or "</style" in theme.lower():
        parser.exit(1, "An embedded resource contains an HTML closing tag.\n")
    page = replace_once(page, '<script defer src="./layout.js"></script>',
                        f"<script>\n{layout}</script>")
    page = replace_once(page, '<link rel="stylesheet" href="./brand.css">',
                        f"<style>\n{theme}</style>")
    directory.mkdir(parents=True, exist_ok=True)
    target = directory / "index.html"
    try:
        with target.open("x", encoding="utf-8") as output:
            output.write(page)
    except FileExistsError:
        parser.exit(1, f"{target} already exists. Choose a new destination.\n")
    print(target)


if __name__ == "__main__":
    main()
