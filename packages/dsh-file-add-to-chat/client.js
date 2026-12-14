window.__ModuleLoader__.load({
  id: '@local/dsh-file-add-to-chat',
  factory() {
    // Reference-insertion helpers ported from dsh-better-sidebar's
    // conversation-draft module (MIT), which drives the explorer's own
    // @-reference button. Kept identical so this action behaves the same way.

    function leadFor(draft) {
      if (String(draft).trim() === '') return '';
      return /\s$/.test(draft) ? '' : ' ';
    }
    function appendText(draft, text) {
      return String(draft) + leadFor(draft) + text;
    }
    function foldClipboardOffset(draft, occurrences, offset) {
      const target = Math.max(0, Math.min(offset, draft.length));
      let shrink = 0;
      for (const occ of occurrences) {
        const end = occ.offset + occ.length;
        if (target >= end) { shrink += occ.length - 1; continue; }
        if (target > occ.offset) { return occ.offset - shrink + 1; }
        break;
      }
      return target - shrink;
    }
    function appendOffset(snap) {
      const draft = snap.draft || '';
      const occurrences = snap.occurrences || [];
      const token = snap.phase === 'claimed' && snap.claim && draft.startsWith(snap.claim.token)
        ? snap.claim.token
        : '';
      if (token === '') return foldClipboardOffset(draft, occurrences, draft.length);
      const rest = draft.slice(token.length);
      const restOcc = occurrences
        .filter(o => o.offset >= token.length)
        .map(o => ({ offset: o.offset - token.length, length: o.length }));
      return 1 + foldClipboardOffset(rest, restOcc, rest.length);
    }
    // `ctx.sessions` is property access, and Cordis REFUSES that without a
    // matching `inject` ("cannot get property ... without inject"). This plugin
    // injects only `betterSidebar`, so reading the service must go through
    // `ctx.get('sessions')`, which bypasses the inject requirement. The old
    // order tried the throwing property first, the catch returned undefined,
    // and `ctx.get('sessions')` was never reached — every insert failed.
    function getSessions(ctx) {
      try {
        const viaGet = ctx.get('sessions');
        if (viaGet) return viaGet;
      } catch (e) {}
      try { return ctx.sessions; } catch (e) { return undefined; }
    }
    // The conversation face is provided per SESSION (a uiSession hook), so the
    // session scope is the authoritative lookup; the root service is the
    // fallback that dsh-better-sidebar itself reads.
    function getConversation(ctx, actx) {
      try {
        if (actx && typeof actx.get === 'function') {
          const scoped = actx.get('conversation');
          if (scoped) return scoped;
        }
      } catch (e) {}
      try { return ctx.get('conversation'); } catch (e) { return undefined; }
    }
    function revisionChanged(ctx, sessionId, revision) {
      try {
        const sessions = getSessions(ctx);
        if (!sessions) return false;
        const actx = sessions.scope(sessionId);
        if (!actx) return false;
        const conv = getConversation(ctx, actx);
        if (!conv) return false;
        const input = conv.input.for(actx);
        const now = input.state.getSnapshot().draftRev;
        if (now === undefined || revision === undefined) return false;
        return now !== revision;
      } catch (e) { return false; }
    }
    function insertDraftReference(ctx, sessionId, reference) {
      let before;
      try {
        const sessions = getSessions(ctx);
        if (!sessions) return false;
        const actx = sessions.scope(sessionId);
        if (!actx) return false;
        const conv = getConversation(ctx, actx);
        if (!conv) return false;
        const input = conv.input.for(actx);
        const snapshot = input.state.getSnapshot();
        if (input.insertReference === undefined || snapshot.draftRev === undefined) return false;
        if (snapshot.phase === 'adjudicating' || snapshot.phase === 'submitting') return false;
        before = snapshot.draftRev;
        const at = appendOffset(snapshot);
        if (at === undefined) return false;
        let rev = snapshot.draftRev;
        let start = at;
        if (leadFor(snapshot.draft) !== '') {
          actx.emit('slash/input-insert-text', {
            text: ' ',
            span: { draftRev: rev, start: at, end: at },
          });
          const after = input.state.getSnapshot();
          if (after.draftRev === rev) return false;
          rev = after.draftRev !== undefined ? after.draftRev : rev;
          start = at + 1;
        }
        const chip = {
          source: reference.source || 'reference',
          ref: reference.ref || reference.text,
          label: reference.label,
          clipboardText: reference.clipboardText || reference.label,
        };
        if (reference.appearance) chip.appearance = reference.appearance;
        return input.insertReference(chip, { draftRev: rev, start: start, end: start });
      } catch (e) {
        return revisionChanged(ctx, sessionId, before);
      }
    }
    function appendToDraft(ctx, sessionId, text) {
      try {
        const sessions = getSessions(ctx);
        if (!sessions) return false;
        const actx = sessions.scope(sessionId);
        if (!actx) return false;
        const conv = getConversation(ctx, actx);
        if (!conv) return false;
        const input = conv.input.for(actx);
        const snapshot = input.state.getSnapshot();
        const draft = snapshot.draft || '';
        const occurrences = snapshot.occurrences || [];
        const hasChips = occurrences.length > 0 || snapshot.phase === 'claimed';
        if (hasChips) {
          const at = appendOffset(snapshot);
          if (snapshot.draftRev === undefined || at === undefined) return false;
          actx.emit('slash/input-insert-text', {
            text: leadFor(draft) + text,
            span: { draftRev: snapshot.draftRev, start: at, end: at },
          });
          return input.state.getSnapshot().draftRev !== snapshot.draftRev;
        }
        input.setDraft(appendText(draft, text));
        return true;
      } catch (e) { return false; }
    }
    function insertReferenceOrText(ctx, sessionId, reference) {
      if (insertDraftReference(ctx, sessionId, reference)) return true;
      return appendToDraft(ctx, sessionId, reference.text);
    }
    function baseName(p) {
      const s = String(p).replace(/[\\/]+$/, '');
      const i = Math.max(s.lastIndexOf('/'), s.lastIndexOf('\\'));
      return i === -1 ? s : s.slice(i + 1);
    }
    function relativePath(root, abs) {
      const a = String(abs).replace(/\\/g, '/');
      if (!root) return a;
      const r = String(root).replace(/\\/g, '/').replace(/\/+$/, '');
      const al = a.toLowerCase();
      const rl = r.toLowerCase();
      if (al === rl) return baseName(a);
      if (al.startsWith(rl + '/')) return a.slice(r.length + 1);
      return a;
    }
    function mentionFor(relativeIn, kind) {
      const p = String(relativeIn).replace(/[\\/]+$/, '');
      if (/[\u0000-\u001f\u007f-\u009f"]/u.test(p)) return undefined;
      const target = kind === 'folder' ? p + '/' : p;
      const mention = /\s/u.test(target) ? '@"' + target + '"' : '@' + target;
      return { mention: mention, label: baseName(p) };
    }
    function isZh(ctx) {
      try {
        const loc = ctx.get('locale') || ctx.locale;
        const snap = loc && loc.getSnapshot ? loc.getSnapshot() : null;
        const active = snap && (snap.active || snap.locale);
        if (!active) return true;
        return String(active).toLowerCase().indexOf('zh') === 0;
      } catch (e) { return true; }
    }
    function insertFileReference(ctx, info) {
      const kind = info.isDir ? 'folder' : 'file';
      const rel = relativePath(info.root, info.path);
      const m = mentionFor(rel, kind);
      if (!m) return { ok: false, msg: '该路径无法表示为 @ 引用' };
      const reference = {
        label: m.label,
        text: m.mention,
        clipboardText: m.mention,
        appearance: kind === 'folder' ? 'folder' : 'file',
      };
      if (insertReferenceOrText(ctx, info.sessionId, reference)) return { ok: true };
      // Diagnose once: name the facade piece that is missing so a future
      // failure is actionable instead of "click the input box".
      try {
        const sessions = getSessions(ctx);
        const actx = sessions && sessions.scope(info.sessionId);
        const conv = getConversation(ctx, actx);
        const input = conv && conv.input ? conv.input.for(actx) : undefined;
        console.warn('[dsh-file-add-to-chat] insert failed', {
          hasSessions: !!sessions,
          hasScope: !!actx,
          hasConversation: !!conv,
          hasInput: !!input,
          hasInsertReference: !!(input && input.insertReference),
          hasSetDraft: !!(input && typeof input.setDraft === 'function'),
        });
      } catch (e) {}
      return { ok: false, msg: '插入失败，请重试' };
    }

    return {
      // `sessions` is a core client service (always present); declaring it also
      // lets the property form `ctx.sessions` resolve, so both lookups work.
      inject: ['betterSidebar', 'sessions'],
      apply(ctx) {
        ctx.effect(function () {
          return ctx.betterSidebar.registerFileAction({
            id: 'file-add-to-chat',
            order: 0,
            label: function () { return isZh(ctx) ? '添加到对话' : 'Add to conversation'; },
            title: function () {
              return isZh(ctx)
                ? '把该文件作为 @ 引用插入当前对话的输入框'
                : 'Insert this file into the conversation as an @ reference';
            },
            dirs: true,
            row: false,
            run: function (info) {
              try {
                if (!info) return;
                if (!info.sessionId) { info.fail('找不到所属会话'); return; }
                const result = insertFileReference(ctx, info);
                if (!result.ok) info.fail(result.msg || '插入失败');
              } catch (error) {
                try { info.fail(error && error.message ? error.message : String(error)); } catch (e) {}
              }
            },
          });
        });
      },
    };
  },
});
