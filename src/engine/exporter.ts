import type {
  BriefAnalysis,
  ClientQuestion,
  MessageFormat,
} from '../types/brief.ts';

export function formatDraftBriefMarkdown(analysis: BriefAnalysis): string {
  const lines: string[] = [
    `# Draft Project Brief: ${analysis.projectTitle}`,
    '',
    `> **Clarity Score:** ${analysis.clarity.score}/100 (${analysis.clarity.riskLabel})`,
    `> **Status:** ${analysis.clarity.confirmedCount} Confirmed · ${analysis.clarity.unclearCount} Unclear · ${analysis.clarity.missingCount} Missing (To be confirmed)`,
    '',
    '## Original Client Request (Quoted Verbatim)',
    `> "${analysis.rawRequest.replace(/\n/g, '\n> ')}"`,
    '',
    '## Project Brief Fields',
  ];

  for (const field of analysis.briefFields) {
    const badge =
      field.status === 'confirmed'
        ? '[Confirmed]'
        : field.status === 'unclear'
          ? '[Unclear]'
          : '[To be confirmed]';
    const quotePart = field.quote ? ` — Quote: "${field.quote.text}"` : '';
    lines.push(`- **${field.label}:** ${field.value} ${badge}${quotePart}`);
  }

  lines.push('', '## Deliverables Checklist');
  for (const item of analysis.checklist) {
    const box = item.checked ? '[x]' : '[ ]';
    const tag = item.status === 'confirmed' ? '(Confirmed)' : '(To be confirmed)';
    lines.push(`- ${box} ${item.label} ${tag}`);
  }

  lines.push('', '## Unclear Wording Flagged');
  const unclear = analysis.items.filter((it) => it.status === 'unclear');
  if (unclear.length === 0) {
    lines.push('- None flagged.');
  } else {
    for (const item of unclear) {
      lines.push(
        `- **${item.title}**: ${item.reason ?? item.detail}`
      );
    }
  }

  return lines.join('\n');
}

export function formatChecklistText(analysis: BriefAnalysis): string {
  const lines: string[] = [`Deliverables Checklist — ${analysis.projectTitle}`, ''];
  for (const item of analysis.checklist) {
    const box = item.checked ? '[x]' : '[ ]';
    const tag = item.status === 'confirmed' ? 'Confirmed' : 'To be confirmed';
    lines.push(`${box} ${item.label} [${tag}]`);
  }
  return lines.join('\n');
}

export function formatClientQuestionsMessage(
  questions: ClientQuestion[],
  projectTitle: string,
  format: MessageFormat
): string {
  const selected = questions.filter((q) => q.include);
  if (selected.length === 0) {
    return 'No questions selected. Check at least one question to build your client reply.';
  }

  const p0 = selected.filter((q) => q.priority === 'P0');
  const p1 = selected.filter((q) => q.priority === 'P1');
  const p2 = selected.filter((q) => q.priority === 'P2');

  if (format === 'whatsapp') {
    const lines: string[] = [
      `Hi! Thanks for sharing the request for *${projectTitle}* 🙌`,
      `Before we lock in scope and timeline, could you confirm a few quick details so we don't guess anything?`,
      '',
    ];
    let num = 1;
    for (const q of [...p0, ...p1, ...p2]) {
      lines.push(`${num}. *[${q.priority}] ${q.topic}:* ${q.question}`);
      num += 1;
    }
    lines.push('', 'Once you reply, I’ll update the brief & checklist right away and share a clear plan!');
    return lines.join('\n');
  }

  const lines: string[] = [
    `Subject: Quick clarification questions — ${projectTitle}`,
    '',
    'Hi,',
    '',
    `Thanks for reaching out about ${projectTitle}. To make sure we quote accurately and build exactly what you expect (without guessing any details), could you please confirm the following points?`,
    '',
  ];

  const appendSection = (heading: string, list: ClientQuestion[]) => {
    if (list.length === 0) return;
    lines.push(`${heading}:`);
    list.forEach((q, idx) => {
      lines.push(`  ${idx + 1}. ${q.topic} — ${q.question}`);
    });
    lines.push('');
  };

  appendSection('Priority 0 — Needed before quoting / kickoff', p0);
  appendSection('Priority 1 — Scope & expectation clarifiers', p1);
  appendSection('Priority 2 — Polish & handoff details', p2);

  lines.push(
    'As soon as we have your answers, I will turn all "To be confirmed" items into a confirmed project brief and deliverables checklist.',
    '',
    'Best regards,'
  );
  return lines.join('\n');
}

export function formatFullReviewMarkdown(
  analysis: BriefAnalysis,
  format: MessageFormat = 'email'
): string {
  return [
    formatDraftBriefMarkdown(analysis),
    '',
    '---',
    '',
    '## Client Clarification Questions',
    '',
    formatClientQuestionsMessage(analysis.questions, analysis.projectTitle, format),
    '',
    '---',
    '_Generated with BriefReady (Evidence-First Project Brief Review — Zero Silent Assumptions)._',
  ].join('\n');
}

export function downloadTextFile(filename: string, content: string, mime = 'text/markdown;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
