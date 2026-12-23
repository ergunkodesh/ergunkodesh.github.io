---
published: false
---

# Setting up a Mac to update the website's message lists

For the first Mac, and again for the church's. All settings are in `website.sh`, and nothing in it names a person or a Mac.

1. Make the folder `~/ek-website`. From this repo's `_tools` folder on github.com, put `build-feed.mjs` and `website.sh` in it. The old Mac isn't needed. If its podcast setting was changed, change it here too.
2. Have Git and Node 22 or newer. If Node is somewhere unusual, change the `PATH` line in `website.sh`.
3. Make a new key: `ssh-keygen -t ed25519 -N "" -f ~/.ssh/ek-website`. Never copy the old one.
4. On GitHub, in this repo's Settings > Deploy keys, add `~/.ssh/ek-website.pub` and check "Allow write access". The key [belongs to this one repo, not to a person](https://docs.github.com/en/authentication/connecting-to-github-with-ssh/managing-deploy-keys). It can write to the whole repo; the command is what limits it to the two lists.
5. Run `ssh -T git@github.com` once and accept GitHub's name. This doesn't test the new key, so it may say "Permission denied". That's fine.
6. Run `zsh ~/ek-website/website.sh refresh`. Expect `OK: this Mac can publish`. It tests the new key each time, even when there is nothing new. A `PROBLEM` about the push means the key lacks write access.
7. In the Claude app on this Mac, open a session in the folder and permission mode of each task, EK 6 and EK 7. In EK 7's, run `zsh ~/ek-website/website.sh check anchorfalls --video <last week's video ID>`. In EK 6's, run the `refresh` line again. Allow both if it asks, and expect `OK`. Otherwise the first Sunday could sit waiting for a click. `refresh` publishes if Beth Messiah has a new recording.
8. When moving, and only after 6 and 7 both worked: delete the old key on GitHub, then the old folder and key on the old Mac.

Also make sure a church account, not only one person's, is an owner of this repo on GitHub. EK 6 and EK 7 have their own paths and sign-ins to move, which this list doesn't cover.
