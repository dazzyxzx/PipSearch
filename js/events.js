// Eventos da linha do tempo, montados a partir dos dados reais (investigações, evidências e observações).
export const VC = { Validada: ['Alta', 'ok'], Pendente: ['Média', 'warn'], Rejeitada: ['Baixa', 'err'] };
export const buildEvents = (invs, evs) => [
  ...invs.map(i => ({ date: i.created, title: `Investigação ${i.id} criada: ${i.name}`, type: 'Investigação', source: 'Plataforma', author: i.owner, tags: [i.type], evidence: null, inv: i.id })),
  ...evs.map(e => ({ date: e.collected, title: `Evidência ${e.id}: ${e.name}`, type: 'Evidência', source: e.origin, author: e.author, tags: [e.type, e.sens], evidence: e.id, conf: VC[e.status], inv: e.inv })),
  ...invs.flatMap(i => (i.notes || []).map(n => ({ date: n.at, title: n.text.slice(0, 160), type: 'Observação', source: 'Analista', author: n.author, tags: [], evidence: null, inv: i.id }))),
].sort((a, b) => b.date.localeCompare(a.date));
