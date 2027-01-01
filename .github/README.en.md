<p align="center">
  <img src="../docs/social.png" width="600" alt="Opensky — Your computer, by voice">
</p>

# Opensky · RedRiver version

[Türkçe](README.md) · **English**

Opensky is an open-source AI agent that lets you use your computer by voice or text. Tell it what you want, and it finds the buttons, clicks and types.

This is a changed version of [Saad Kamal’s Opensky](https://github.com/saadkamal/opensky). The name and the look are the same. What’s different is that **clicks land where they should** and that you can also use **Claude and Evren**. It isn’t an official release of the original project.

[What’s new](#whats-new) · [What’s fixed](#whats-fixed) · [Test results](#test-results) · [Install](#install) · [The original guide](../README.md)

<table>
<tr><td width="50%"><img src="../design/screens/claude.jpg" alt="The Use Claude Code page in setup"></td><td width="50%"><img src="../design/screens/settings-ai-evren.jpg" alt="Evren and DeepSeek V4.1 Flash in Settings"></td></tr>
<tr><td align="center">Use your Claude plan</td><td align="center">Use your Evren key</td></tr>
</table>

The pictures come from the design files.

## What’s new

- **Claude Code connection.** No API key needed. It uses the sign-in of the Claude Code on your computer, and requests count toward your Claude plan. It doesn’t connect until you say so. [asklokesh](https://github.com/saadkamal/opensky/pull/790) wrote the connection. The confirmation, error screens and translations were added here.
- **Evren connection.** Use [Türkiye’s EVREN platform](https://evren.ssyz.org.tr) with your own key. The suggested model is DeepSeek V4.1 Flash. If `EVREN_API_KEY` is set, you don’t need to paste the key, but Opensky never switches to Evren unless you choose it.
- **Measuring how a model points.** Some models give a place in pixels, others as a number from 0 to 1000. Opensky measures this for each model with a drawing. Your screen isn’t sent for it.
- **Answers in between.** While Claude thinks, the short sentence it wrote about its last steps shows below the bar. A sentence with a word that Opensky typed is left out.
- **A warning about models that miss.** Settings tells you if the model you chose often misses buttons.
- **Two tests with a real AI.** `npm run test:aim` measures where a model would click, and `npm run test:understanding` gives it small tasks. Neither touches the real desktop. Both also work with Claude and Evren.
- **The version’s name.** Settings shows **RedRiver** next to the version number.

## What’s fixed

### Found in this version

- **Clicks landed on the wrong button.** Answers in pixels were read as 0 to 1000. In the same test, GPT-6 Luna hit 2 of 24 keys before and hits all 24 now.
- **Close-up steps** had the same mistake.
- **A step you allowed could pause.** If something around the button changed as you pressed **Allow**, the request stopped, and **Carry on** could end the same way. Now the AI looks again, and Opensky asks you again and says why. Your earlier answer never counts for the new picture.
- **Long forms and quizzes stopped halfway.** Pressing the same button on every page, such as Submit or Next, was taken for a loop, and the sixth press ended the request with “did the first part, but can’t tell if it’s finished”. A step no longer counts as repeated if something new came in between or if you allowed it yourself. If Opensky still stops, **Carry on** continues the request.
- **The taskbar could hold up a button beside it.** When the clock or its icons changed, the button right above them counted as changed too.
- **An update could have removed these changes.** Opensky no longer offers the original’s installer and only looks at the releases of this repository.
- **Some tests failed for no reason.** Two tests failed when the computer was busy or another window was in front.

### Taken from the original project

These fixes weren’t merged in the original project yet on 31 December 2026. Each was reviewed before it was added.

| Fix | By |
| --- | --- |
| The result of a click is checked after the screen settles | [MoncefAfif · 1165](https://github.com/saadkamal/opensky/pull/1165) |
| A close-up offers only the steps that can run in it | [MoncefAfif · 1207](https://github.com/saadkamal/opensky/pull/1207) |
| Local models aren’t offered close-ups that they can’t use | [kristoff-ZZH · 1200](https://github.com/saadkamal/opensky/pull/1200) |
| Buttons are read faster on Windows | [BusanGukbap · 1181](https://github.com/saadkamal/opensky/pull/1181) |
| A window that flashes up on Windows doesn’t stop the task | [mantexz · 1072](https://github.com/saadkamal/opensky/pull/1072) |
| Numbered buttons are checked at their exact center | [MoncefAfif · 1233](https://github.com/saadkamal/opensky/pull/1233) |
| The number stays on its button when a similar one appears | [MoncefAfif · 1209](https://github.com/saadkamal/opensky/pull/1209) |
| “Stop!” and “Never mind” at the end of a request are heard | [saadkamal and FieldHacker · 1242](https://github.com/saadkamal/opensky/pull/1242) |
| Half a command doesn’t run when speech recognition times out | [MoncefAfif · 1206](https://github.com/saadkamal/opensky/pull/1206) |
| The wait ends when speech recognition hangs at startup | [MoncefAfif · 1234](https://github.com/saadkamal/opensky/pull/1234) |
| Pending speech is discarded when “Hey Opensky” is turned off | [MoncefAfif · 1229](https://github.com/saadkamal/opensky/pull/1229) |

## Test results

On 31 December 2026, on one Windows 11 computer, in the real Calculator:

| Model | Connection | Right key | 47 × 6 |
| --- | --- | ---: | ---: |
| **Claude Sonnet 5.6** | Claude Code | 10 of 10 | 3 of 3 |
| GPT-6 Luna | ChatGPT | 10 of 10 | 0 of 7 |
| DeepSeek V4.1 Flash | Evren | 8 of 10 | 0 of 3 |
| Qwen 3.8 Flash Next | Evren | 3 of 10 | 0 of 3 |

I recommend Claude for anything with several steps. It finished the multiplication in 32 to 34 seconds. [All measurements](../docs/desktop-benchmarks.md#where-a-real-ai-points)

**Not tested:** Mac, Linux, the microphone and Gemini.

## Install

There’s no installer for this version. It runs from source. You need [Node.js 24](https://nodejs.org) and Git.

```sh
git clone https://github.com/RedRiveRR/opensky-redriver.git
cd opensky-redriver
node scripts/check-lockfile.js
npm ci --ignore-scripts
npm start
```

Choose your AI in setup, or later under **Settings → Your AI → Switch**. For Claude, first install [Claude Code](https://claude.com/claude-code) and sign in.

- **Voice.** Typing works right away. To turn speech into text on your computer, build the speech server with `npm run whisper`. That wasn’t tested in this version.
- **If the original Opensky is installed too**, they share their settings. Don’t open both at once.
- The download links in [the original guide](../README.md) install the original app, without the changes made here.

## Good to know

- **Opensky uses the real mouse and keyboard.** Close private windows and watch what it does. **Stop** or <kbd>Esc</kbd> ends it.
- **The AI you choose gets pictures of your screen.** [SECURITY.md](../SECURITY.md#what-leaves-your-computer) says who receives what.
- **Evren records requests**, and its terms forbid sending personal or confidential information. Don’t use it with something private on the screen.
- **The Claude Code connection is for your own plan.** Anthropic’s terms aren’t fully clear about using it from a desktop app.

## Get what’s new in the original

```sh
git remote add upstream https://github.com/saadkamal/opensky.git
git fetch upstream
git merge upstream/main
npm ci --ignore-scripts
npm run check
```

## License

[MIT](../LICENSE). Opensky was made by Saad Kamal and Opensky contributors. Please report bugs in this version here, not to them.
