# Security

CRAP is a command-line tool that reads and writes Markdown files in a project's `crap/` folder. It makes no network requests and runs no code from the records it reads.

## Reporting a vulnerability

Please report vulnerabilities privately through GitHub's private vulnerability reporting, on this repository's **Security** tab. Do not open a public issue.

## Scope

In scope: the `crap` command and the libraries in `lib/`. For example, a crafted record that makes the tool write outside the folder it was given, or consume unbounded resources.

Out of scope: the content of records. CRAP's classifications describe intent and do not enforce access; see [governance](docs/spec/governance.md#enforcement).
