# FreshMart Project

A platform where grocers each run their own branded online store. Customers order online and pay on delivery.

- [Status](STATUS.md): where the project is now
- [Documents](docs/README.md): requirements, architecture, specs and plan
- [Designs](docs/design/): open `index.html` in a browser to see the customer pages

## How to run

You need Node 26 (see `.nvmrc`; with nvm, run `nvm use`).

```sh
npm install        # also turns on the commit hook
npm run dev        # http://localhost:5173
```

To run the built app:

```sh
npm run build
ORIGIN=http://localhost:3000 node build   # see .env.example
```

`npm run verify` runs every check. The other commands are listed in [CLAUDE.md](CLAUDE.md#commands).
