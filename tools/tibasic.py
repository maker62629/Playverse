"""Tiny TI-BASIC tokenizer for the Playverse calculator games (TI-84 Plus CE .8xp).

Write programs in plain text using these spellings:
  ->  store arrow      !=  not equal     <= >=  comparisons
  ~   negative sign    L1..L6 lists      Str0..Str9 strings   [A]..[J] matrices
Usage: python3 tools/tibasic.py SOURCE.txt NAME OUT.8xp
"""
import struct
import sys

TOKENS = {
    # two-byte tokens
    "randInt(": b"\xBB\x0A", "sub(": b"\xBB\x0C", "inString(": b"\xBB\x0F",
    "length(": b"\xBB\x2B",
    # commands
    "ClrHome": b"\xE1", "Disp ": b"\xDE", "Output(": b"\xE0", "Input ": b"\xDC",
    "Pause": b"\xD8", "getKey": b"\xAD", "Fill(": b"\xE2", "Stop": b"\xD9",
    "If ": b"\xCE", "Then": b"\xCF", "Else": b"\xD0", "While ": b"\xD1",
    "Repeat ": b"\xD2", "For(": b"\xD3", "End": b"\xD4",
    # functions
    "dim(": b"\xB5", "sum(": b"\xB6", "not(": b"\xB8", "int(": b"\xB1",
    "abs(": b"\xB2", "fPart(": b"\xBA", "max(": b"\x19", "min(": b"\x1A",
    " and ": b"\x40", " or ": b"\x3C",
    # symbols
    "->": b"\x04", "!=": b"\x6F", "<=": b"\x6D", ">=": b"\x6E", "=": b"\x6A",
    "<": b"\x6B", ">": b"\x6C", "+": b"\x70", "-": b"\x71", "*": b"\x82",
    "/": b"\x83", "~": b"\xB0", "(": b"\x10", ")": b"\x11", "{": b"\x08",
    "}": b"\x09", "[": b"\x06", "]": b"\x07", '"': b"\x2A", ",": b"\x2B",
    " ": b"\x29", "?": b"\xAF", "!": b"\x2D", ":": b"\x3E", ".": b"\x3A",
}
for n in range(1, 7):
    TOKENS[f"L{n}"] = bytes([0x5D, n - 1])
for n in range(10):
    TOKENS[f"Str{n}"] = bytes([0xAA, (n - 1) % 10])
for i, c in enumerate("ABCDEFGHIJ"):
    TOKENS[f"[{c}]"] = bytes([0x5C, i])

KEYS = sorted(TOKENS, key=len, reverse=True)


def tokenize_line(line):
    out = b""
    i = 0
    in_string = False
    while i < len(line):
        if line[i] == '"':
            in_string = not in_string
            out += b"\x2A"
            i += 1
            continue
        if in_string:
            # inside a string only plain characters (and a few symbols)
            c = line[i]
            if "A" <= c <= "Z" or c.isdigit():
                out += c.encode()
            elif c in " ?!:.,+-*/=<>[]()'":
                if c == "'":
                    raise ValueError("apostrophe not supported: " + line)
                out += TOKENS[c] if c not in "<>=" else TOKENS[c]
            else:
                raise ValueError(f"bad char {c!r} in string: {line}")
            i += 1
            continue
        for k in KEYS:
            if line.startswith(k, i):
                out += TOKENS[k]
                i += len(k)
                break
        else:
            c = line[i]
            if "A" <= c <= "Z" or c.isdigit():
                out += c.encode()
                i += 1
            else:
                raise ValueError(f"bad char {c!r} at {i}: {line}")
    return out


def tokenize(src):
    lines = [l.strip() for l in src.splitlines()]
    lines = [l for l in lines if l and not l.startswith("#")]
    return b"\x3F".join(tokenize_line(l) for l in lines)


def build_8xp(body, name, comment="Playverse calculator game"):
    data = struct.pack("<H", len(body)) + body
    vname = name.encode().ljust(8, b"\0")
    entry = (struct.pack("<HH", 0x0D, len(data)) + b"\x05" + vname + b"\x00\x00"
             + struct.pack("<H", len(data)) + data)
    hdr = b"**TI83F*\x1A\x0A\x00" + comment.encode()[:42].ljust(42, b"\0") + struct.pack("<H", len(entry))
    return hdr + entry + struct.pack("<H", sum(entry) & 0xFFFF)


if __name__ == "__main__":
    src, name, out = sys.argv[1:4]
    body = tokenize(open(src).read())
    open(out, "wb").write(build_8xp(body, name))
    print(f"{name}: {len(body)} bytes")
