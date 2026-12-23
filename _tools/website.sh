#!/bin/zsh
# Puts a message on the church website's list. All the settings are here.
# On the Mac that uses it, keep this file and build-feed.mjs together in ~/ek-website.
# What it can do: the first lines of build-feed.mjs. How to set up a Mac: mac-checklist.md.

export EK_REPO="git@github.com:ergunkodesh/ergunkodesh.github.io.git"
export EK_KEY="$HOME/.ssh/ek-website"                             # a key for this one repo
export EK_SITE="https://ergunkodesh.org/"
export EK_PODCAST="https://bethmessiah.us/podcasts/messages.rss"  # empty ("") when that podcast ends
export PATH="/opt/homebrew/opt/node@22/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"

exec node "${0:A:h}/build-feed.mjs" "$@"
