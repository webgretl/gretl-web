# Draft for P18: message to gretl-devel

**Not sent.** For the owner to edit and send, or approve. The list is
[gretl-devel](https://gretlml.univpm.it/postorius/lists/gretl-devel.gretlml.univpm.it/); posting probably needs a subscription.

Before sending:
- Settle the two open questions in `THIRD-PARTY-NOTICES.md`, or leave the paragraph on them in.
- Publish the GUI (P17) and put its address in place of [GUI ADDRESS], or delete that sentence.
- Rerun `scripts/upstream-patches.sh` if upstream has moved on, and check the numbers below.
- Sign with the name you want to use on a public list.

---

**Subject:** gretl compiled to WebAssembly: some portability patches, and a question about the name

Dear Allin, Jack and all,

I have been working on an unofficial port of gretl to WebAssembly, so that it runs in a web browser without
installation. [OWNER: one sentence on why you are doing this.]

It uses gretl's own source code (git of 26 December 2026) with a small set of patches. There are two versions:

- a script console around libgretl: https://webgretl.github.io/gretl-web/
- the real GTK 3 GUI in a browser tab, plots included: [GUI ADDRESS]

The code is at https://github.com/webgretl/gretl-web, under GPL 3. Data files are processed in the browser and are not
uploaded. I should say that most of the porting work was done with an AI assistant (Claude Code), so please read the
patches with that in mind.

To check the numbers, I run 158 cases (your unittests scripts, nasty.inp and nistcheck) in a native build and in the
WebAssembly build and compare the output. 140 match, 17 fail in the same way in both (for example because gnuplot isn't
there), one uses unseeded random numbers, and there are no other differences.

I have three questions.

1. Would you consider some of the patches? There are 11, as a "git am" series:
   https://github.com/webgretl/gretl-web/tree/dev/upstream
   - One fixes a link error with --disable-www: csvdata.c calls try_http(), which isn't compiled in that case.
   - Four give GUI signal handlers the exact type GTK calls them with, through small wrapper functions. x86 tolerates the
     present mismatches, but WebAssembly stops the program. They are long (about 1,200 added lines) but mechanical, and I
     can restructure them if you would rather change the handlers themselves.
   - Six are short blocks under #ifdef __EMSCRIPTEN__ and change nothing on other platforms.

2. Are you happy with the name? The pages say "gretl" and describe the port as experimental and unofficial, and ask
   users not to send you its problems. If you would prefer another name or wording, I will change it.

3. Browsers only let a page download from another server if that server allows it (a CORS header). Would you consider
   that for the database and function package downloads? Without it, those menu items can't work in the browser.

Two licensing points are still open on my side: the GIMP WebAssembly port, whose GTK build I use, doesn't state a licence, and
gnuplot is at present linked into the same module as gretl. I would welcome your view on the second.

I am not asking you to support or maintain any of this. Thank you for gretl, and for any comments.

Best regards,
[OWNER NAME]
