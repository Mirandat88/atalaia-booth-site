// Conta na nuvem: tela de entrada (por cima de tudo até entrar), aba Conta e pessoas da empresa (administrador).
(() => {
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const LEVEL = { administrador: "Administrador", gerente: "Gerente", operador: "Operador" };
  let signup = false, acc = null, pending = null; // pending: esperando o código do e-mail ({ purpose, email })
  let signupPass = ""; // a senha que acabou de criar: depois de abrir o link, “Entrar” usa ela (sem digitar de novo)
  let chosen = null, other = false; // login guardado escolhido (que pede senha) / “Entrar com outra conta”
  $("lgKeepRow").hidden = !!window.PANEL;
  if (!window.PANEL) $("lgMode").hidden = $("acOut").hidden = true; // equipamento: só a conta visualize360, sem criar conta nem trocar usuário
  $("lgShow").onclick = () => {
    const show = $("lgPass").type === "password";
    $("lgPass").type = show ? "text" : "password";
    $("lgShow").textContent = show ? "esconder" : "ver";
  };

  // ---------- tela de entrada ----------
  const msg = (text, isError) => { $("lgMsg").textContent = text ?? ""; $("lgMsg").style.color = isError ? "var(--rec)" : ""; };
  const mode = s => {
    signup = s;
    pending = null;
    chosen = null;
    $("lgCodeRow").hidden = true;
    $("lgPassRow").hidden = false;
    $("lgEmail").disabled = false;
    $("lgPassLabel").textContent = "Senha";
    $("lgTitle").textContent = s ? "Criar conta" : "Entrar";
    $("lgGo").textContent = s ? "Criar conta" : "Entrar";
    $("lgMode").textContent = s ? "Já tenho conta" : "Criar conta";
    $("lgPass").autocomplete = s ? "new-password" : "current-password";
    $("lgKeepRow").hidden = s || !!window.PANEL; // só ao entrar no equipamento (no painel, quem guarda é o navegador)
    $("lgKeep").checked = false;
    msg("");
  };
  $("lgMode").onclick = () => {
    if (chosen || (other && !signup)) { mode(false); other = false; $("lgEmail").value = $("lgPass").value = ""; return render(acc); } // volta para os logins guardados
    mode(pending ? false : !signup);
  };
  $("lgOther").onclick = () => { other = true; mode(false); $("lgMode").textContent = "Voltar"; render(acc); $("lgEmail").focus(); };

  // logins guardados neste PC: operador entra com um toque; administrador e gerente digitam a senha
  function renderSaved(logins) {
    $("lgSavedList").innerHTML = logins.map((l, i) => `
      <div class="row" style="flex-wrap:nowrap;gap:6px">
        <button class="lg-pick" data-i="${i}"><b>${esc(l.name || l.email)}</b><small>${LEVEL[l.level]}${l.level === "operador" ? "" : l.keep ? " · senha lembrada" : " · senha"}</small></button>
        <button class="lg-forget" data-forget="${i}" title="Tirar este login deste PC" aria-label="Tirar este login deste PC">×</button>
      </div>`).join("");
    $("lgSavedList").querySelectorAll("[data-i]").forEach(b => (b.onclick = () => {
      const l = logins[b.dataset.i];
      if (l.level === "operador" || l.keep) { msg("Entrando…"); return send({ type: "account.pick", id: l.id }); }
      mode(false);
      chosen = l;
      render(acc);
      $("lgEmail").value = l.email;
      $("lgEmail").disabled = true;
      $("lgPassLabel").textContent = `Senha de ${l.name || l.email}`;
      $("lgMode").textContent = "Voltar";
      $("lgPass").focus();
    }));
    $("lgSavedList").querySelectorAll("[data-forget]").forEach(b => (b.onclick = () => {
      const l = logins[b.dataset.forget];
      if (confirm(`Tirar o login de ${l.name || l.email} deste PC?\n\nA conta continua existindo; para usar de novo, entre com e-mail e senha.`))
        send({ type: "account.forget", id: l.id });
    }));
  }
  // o código chegou por e-mail: confirmar a conta nova ou criar a senha nova
  const askCode = (purpose, email) => {
    pending = { purpose, email };
    $("lgEmail").value = email;
    $("lgEmail").disabled = true;
    $("lgCodeRow").hidden = false;
    $("lgCode").value = "";
    $("lgPassRow").hidden = purpose === "signup";
    $("lgKeepRow").hidden = true; // código do e-mail ou senha nova: “lembrar” só na entrada normal
    $("lgCodeRow").hidden = purpose === "newPassword"; // veio pelo link: só falta a senha
    $("lgPassLabel").textContent = "Senha nova (pelo menos 6 caracteres)";
    $("lgPass").value = "";
    $("lgTitle").textContent = purpose === "signup" ? "Confirme o e-mail" : "Senha nova";
    $("lgGo").textContent = purpose === "signup" ? "Entrar" : "Salvar senha e entrar";
    if (purpose === "newPassword") { msg("Crie a senha nova (pelo menos 6 caracteres)."); $("lgForm").hidden = false; $("lgPass").focus(); return; }
    $("lgMode").textContent = "Voltar";
    // sem servidor de e-mail próprio, o Supabase manda um link no lugar do código
    msg(purpose === "signup"
      ? `Mandamos um e-mail para ${email} (veja o spam). Abra o link do e-mail NESTE computador: o app entra sozinho.`
      : `Mandamos um e-mail para ${email} (veja o spam). Abra o link do e-mail NESTE computador para criar a senha nova.`);
    $("lgCode").focus();
  };
  $("lgGo").onclick = () => {
    if (pending) {
      if (pending.purpose === "newPassword") {
        if ($("lgPass").value.length < 6) return msg("A senha nova precisa ter pelo menos 6 caracteres.", true);
        return send({ type: "account.newPassword", password: $("lgPass").value });
      }
      const code = $("lgCode").value.trim();
      if (!code && pending.purpose === "signup") { // abriu o link do e-mail: entra com a senha que acabou de criar
        msg("Entrando…");
        return send({ type: "account.login", email: pending.email, password: signupPass });
      }
      if (!/^\d{6,10}$/.test(code)) return msg("Digite o código de números que chegou no e-mail.", true);
      msg("Conferindo…");
      return send({ type: "account.verify", ...pending, code, password: $("lgPass").value });
    }
    if (chosen) {
      if (!$("lgPass").value) return msg("Digite a senha.", true);
      msg("Entrando…");
      return send({ type: "account.pick", id: chosen.id, password: $("lgPass").value, keep: $("lgKeep").checked });
    }
    const email = $("lgEmail").value.trim(), password = $("lgPass").value;
    if (!email || !password) return msg("Digite o e-mail e a senha.", true);
    msg(signup ? "Criando a conta…" : "Entrando…");
    if (signup) signupPass = password;
    send({ type: signup ? "account.signup" : "account.login", email, password, keep: !signup && $("lgKeep").checked });
  };
  $("lgPass").onkeydown = e => { if (e.key === "Enter") $("lgGo").click(); };
  $("lgForgot").onclick = () => {
    const email = $("lgEmail").value.trim();
    if (!email) return msg("Digite o seu e-mail e toque de novo em “Esqueci a senha”.", true);
    send({ type: "account.recover", email });
  };
  $("lgCreate").onclick = () => {
    const empresa = $("lgCompanyName").value.trim(), nome = $("lgName").value.trim();
    if (!empresa || !nome) return msg("Digite o nome da empresa e o seu nome.", true);
    send({ type: "account.createCompany", empresa, nome, bring: $("lgBring").checked });
  };
  $("lgRetry").onclick = () => send({ type: "account.sync" });
  $("lgOut").onclick = $("acOut").onclick = () => {
    if (!acc?.ready || confirm("Trocar de usuário?\n\nO app volta para a tela de entrada; os logins guardados continuam nela."))
      send({ type: "account.logout" });
  };

  // ---------- aba Conta ----------
  $("acSync").onclick = () => send({ type: "account.sync" });
  $("acInvite").onclick = () => {
    const email = $("acEmail").value.trim();
    if (!email) return toast("Digite o e-mail da pessoa.", true);
    send({ type: "account.invite", email, nivel: $("acLevel").value });
    $("acEmail").value = "";
  };

  function renderMembers(m) {
    const levels = l => Object.entries(LEVEL).map(([v, t]) => `<option value="${v}"${v === l ? " selected" : ""}>${t}</option>`).join("");
    $("acMembers").innerHTML = m.members.map((p, i) => `
      <div class="adm-row${p.desativado ? " off" : ""}">
        <span><b>${esc(p.nome || p.email)}</b><br><small>${esc(p.email)}${p.user_id === m.me ? " · você" : ""}${p.desativado ? " · desativado" : ""}</small></span>
        <select data-i="${i}">${levels(p.nivel)}</select>
        <button class="ghost" data-off="${i}">${p.desativado ? "Reativar" : "Desativar"}</button>
      </div>`).join("");
    const set = (p, nivel, disabled) => send({ type: "account.setMember", id: p.user_id, nivel, disabled });
    $("acMembers").querySelectorAll("select").forEach(s => (s.onchange = () => { const p = m.members[s.dataset.i]; set(p, s.value, p.desativado); }));
    $("acMembers").querySelectorAll("[data-off]").forEach(b => (b.onclick = () => { const p = m.members[b.dataset.off]; set(p, p.nivel, !p.desativado); }));
    $("acInvites").innerHTML = m.invites.length ? "<h2>Convites esperando a pessoa entrar</h2>" + m.invites.map((c, i) => `
      <div class="adm-row"><span><b>${esc(c.email)}</b><br><small>${LEVEL[c.nivel]}</small></span><span></span><button class="ghost" data-cancel="${i}">Cancelar</button></div>`).join("") : "";
    $("acInvites").querySelectorAll("[data-cancel]").forEach(b => (b.onclick = () => send({ type: "account.cancelInvite", email: m.invites[b.dataset.cancel].email })));
  }

  // ---------- Equipamentos: o evento ativo e os números de cada PC da conta ----------
  $("acPcSave").onclick = () => send({ type: "account.pcName", name: $("acPcName").value });
  const LIVE_MIN = 20; // o equipamento avisa de 10 em 10 min: mais de 20 sem aviso = app fechado (ou sem internet)
  function seen(v) {
    if (!v) return "versão antiga: atualize para aparecer aqui";
    const min = Math.max(0, Math.round((Date.now() - new Date(v)) / 60000));
    return min < LIVE_MIN ? "● ligado" : min < 60 ? `visto há ${min} min` : min < 24 * 60 ? `visto há ${Math.round(min / 60)} h` : `visto em ${new Date(v).toLocaleDateString("pt-BR")}`;
  }
  function renderPcs(m) {
    const live = p => p.visto && Date.now() - new Date(p.visto) < LIVE_MIN * 60000;
    const list = [...m.list].sort((a, b) => live(b) - live(a) || (a.nome || a.pc).localeCompare(b.nome || b.pc));
    $("acPcList").innerHTML = list.length ? list.map(p => `
      <div class="adm-row${live(p) ? "" : " off"}">
        <span><b>${esc(p.nome || p.pc)}</b>${p.pc === m.me ? " · este" : ""}<br><small>${p.nome ? esc(p.pc) + " · " : ""}${esc((p.versao || "").split("+")[0])} · ${seen(p.visto)}</small></span>
        <span>${p.ativo ? `<b>${esc(p.evento || "Evento que ainda não chegou")}</b><br><small>${p.sessoes ?? 0} sessões · ${p.fotos ?? 0} fotos · ${p.impressoes ?? 0} impressões</small>` : "<small>Nenhum evento ativo</small>"}</span>
      </div>`).join("") : `<p class="hint">Nenhum equipamento ainda.</p>`;
    const mine = m.list.find(p => p.pc === m.me);
    if (mine && document.activeElement !== $("acPcName")) $("acPcName").value = mine.nome ?? "";
  }
  setInterval(() => { if (!$("tab-account").hidden && acc?.ready && !document.hidden) send({ type: "account.pcs" }); }, 20000);

  host?.addEventListener("message", e => {
    const m = e.data;
    if (!$("login").hidden && (m.type === "error" || m.type === "info")) msg(m.message, m.type === "error"); // a tela de entrada cobre os avisos
    if (m.type === "members") return renderMembers(m);
    if (m.type === "pcs") return renderPcs(m);
    if (m.type === "accountCode") return askCode(m.purpose, m.email);
    if (m.type !== "account") return;
    acc = m;
    render(m);
    if (m.logged && m.unlocked && m.disabled) msg("O seu acesso foi desativado pelo administrador da empresa.", true);
    if (m.ready) { mode(false); other = false; $("lgPass").value = ""; msg(""); }
    for (const l of Object.keys(LEVEL)) document.body.classList.toggle("role-" + l, m.ready && m.level === l);
    $("acWho").innerHTML = m.ready ? `<b>${esc(m.name || m.email)}</b> · ${esc(m.email)}<br>${esc(m.company)} · ${LEVEL[m.level]}` : "";
    $("acState").textContent = m.error ?? (m.lastSync ? `Sincronizado às ${m.lastSync}.` : "Sincronizando…");
    $("acPeople").hidden = m.level !== "administrador";
  });
  // a tela de entrada: logins guardados, o formulário (e-mail e senha, código, senha nova) ou criar a empresa
  function render(m) {
    if (!m) return;
    $("login").hidden = m.ready;
    const entering = m.unlocked === false; // app: ainda escolhendo quem entra nesta abertura (o painel online não tem isso)
    const saved = false; // 14/12/2026: o equipamento entra sozinho na conta visualize360 (sem escolher quem usa)
    if (!window.PANEL && !$("lgEmail").value) $("lgEmail").value = "visualize360rec@gmail.com";
    $("lgSaved").hidden = !saved;
    if (saved) { renderSaved(m.logins); $("lgTitle").textContent = "Quem vai usar?"; }
    $("lgForm").hidden = saved || (m.logged && !entering && pending?.purpose !== "newPassword");
    $("lgCompany").hidden = entering || !m.logged || m.disabled || !m.needsCompany;
  }

  document.addEventListener("screen", e => { if (e.detail === "account") { send({ type: "account.members" }); send({ type: "account.pcs" }); } });
})();
