/* exported ContentCatalog */
const ContentCatalog = (function () {
  const LEGACY_CONTENT_SET_ID = 'legacy-unclassified';
  const contentSets = [
    {
      schemaVersion: 'content-v1',
      contentSetId: LEGACY_CONTENT_SET_ID,
      academicYear: null,
      term: 'legacy',
      version: 0,
      status: 'retired',
      grade: '3-ano',
      displayName: 'Acervo anterior',
      isCurrent: true,
    },
    {
      schemaVersion: 'content-v1',
      contentSetId: '2026-t1-v1',
      academicYear: 2026,
      term: 't1',
      version: 1,
      status: 'published',
      grade: '3-ano',
      displayName: '1º trimestre de 2026',
      isCurrent: false,
    },
    {
      schemaVersion: 'content-v1',
      contentSetId: '2026-t2-v1',
      academicYear: 2026,
      term: 't2',
      version: 1,
      status: 'published',
      grade: '3-ano',
      displayName: '2º trimestre de 2026',
      isCurrent: false,
    },
    {
      schemaVersion: 'content-v1',
      contentSetId: '2026-t3-v1',
      academicYear: 2026,
      term: 't3',
      version: 1,
      status: 'published',
      grade: '3-ano',
      displayName: '3º trimestre de 2026',
      isCurrent: false,
    },
    {
      schemaVersion: 'content-v1',
      contentSetId: '2026-t3-v2',
      academicYear: 2026,
      term: 't3',
      version: 2,
      status: 'published',
      grade: '3-ano',
      displayName: 'Provas finais — novembro de 2026',
      isCurrent: true,
      publicationMode: 'by-subject',
      publishedSubjects: ['portugues', 'geografia'],
      publishedTopics: [
        'dicionario',
        'encontro-consonantal',
        'uso-de-eza-e-esa',
        'usos-da-agua',
        'percurso-da-agua',
        'agua-potavel-reuso-e-reaproveitamento',
        'agua-nos-centros-urbanos',
        'agua-no-campo',
        'municipio',
        'integracao-e-infraestrutura-urbana-e-rural',
        'desigualdades-urbanas-e-rurais',
        'tecnologia-no-campo',
      ],
    },
  ];

  if (typeof window !== 'undefined' && Array.isArray(window.quizCurricula)) {
    contentSets.unshift(...window.quizCurricula.slice().reverse());
  }

  function getPublished() {
    return contentSets.filter(function (contentSet) {
      return contentSet.status === 'published';
    });
  }

  function getById(contentSetId) {
    return contentSets.find(function (contentSet) {
      return contentSet.contentSetId === contentSetId;
    });
  }

  function getDefault() {
    return (
      getPublished().find(function (contentSet) {
        return contentSet.isCurrent;
      }) || getPublished()[0]
    );
  }

  return {
    LEGACY_CONTENT_SET_ID,
    getAll: function () {
      return contentSets.slice();
    },
    getPublished,
    getById,
    getDefault,
  };
})();
