window.quizCurricula = [];
window.registerQuizSubject = function ({ meta, questions }) {
  const source = window.QuestionsDataSources[meta.subject];
  source.questions.push(...questions);
  let entry = window.quizCurricula.find(
    (set) => set.contentSetId === meta.contentSetId,
  );
  if (!entry) {
    const { subject, ...info } = meta;
    entry = {
      ...info,
      schemaVersion: 'content-v1',
      publicationMode: 'by-subject',
      status: 'published',
      publishedSubjects: [subject],
      isCurrent: true,
    };
    window.quizCurricula.push(entry);
  } else entry.publishedSubjects.push(meta.subject);
};
