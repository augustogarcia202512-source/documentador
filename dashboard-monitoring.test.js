const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const start = html.indexOf('  function buildMonitoringDashboardData(project, cases) {');
const end = html.indexOf('  async function renderDashboardMonitoring(', start);
assert.ok(start !== -1 && end !== -1, 'monitoring dashboard helper must exist');

function buildData(project, cases) {
  const context = {
    getActiveExecutionCycle: () => null,
    getCasesInCycleScope: (_, records) => records,
    getQaCaseStatusCounts: (records) => ({
      counts: {
        pass: records.filter((item) => item.executionStatus === 'pass').length,
        failed: records.filter((item) => item.executionStatus === 'failed').length,
        blocked: records.filter((item) => item.executionStatus === 'blocked').length,
      },
      total: records.length,
      executed: records.filter((item) => ['pass', 'failed', 'blocked', 'in-progress'].includes(item.executionStatus)).length,
      evaluated: records.filter((item) => ['pass', 'failed'].includes(item.executionStatus)).length,
      executionPercent: records.length ? Math.round(records.filter((item) => item.executionStatus !== 'not-executed').length / records.length * 100) : 0,
      approvalPercent: 100,
      failurePercent: records.length ? Math.round(records.filter((item) => item.executionStatus === 'failed').length / records.length * 100) : 0,
    }),
    getCaseExecutionStatus: (item) => item.executionStatus,
    getDashboardProjectAssignees: (project) => Array.isArray(project.issueAssignees) ? project.issueAssignees : [],
    getDashboardIssueCase: () => null,
    formatDashboardIssueDate: () => '2026-12-02',
  };
  const build = vm.runInNewContext(
    `(function () { ${html.slice(start, end)}; return buildMonitoringDashboardData; })()`,
    context,
  );
  return build(project, cases);
}

test('monitoring data summarizes suites and open issue deviations', () => {
  const project = {
    suites: [{ id: 'suite-1', name: 'Suite Login' }],
    issueAssignees: ['Analista QA', 'Líder QA'],
    monitoringPlan: { suites: { 'suite-1': { responsible: 'Analista QA', plannedEnd: '2026-12-20', plannedCases: 5 } } },
    issues: [{ id: 'issue-1', suiteId: 'suite-1', displayId: 'TC-01', findingTitle: 'Error de autenticación', severity: 'High', priority: 'High', status: 'Open', assignee: 'Analista QA' }],
  };
  const cases = [{ suiteId: 'suite-1', executionStatus: 'pass' }];
  const data = buildData(project, cases);
  assert.equal(data.summary.designed, 1);
  assert.equal(data.summary.executed, 1);
  assert.equal(data.summary.approved, 1);
  assert.equal(data.schedule[0].responsible, 'Analista QA');
  assert.equal(data.schedule[0].plannedCases, 5);
  assert.equal(data.schedule[0].executedCases, 1);
  assert.equal(data.deviations.length, 1);
  assert.equal(data.deviations[0].suiteName, 'Suite Login');
});

test('monitoring dashboard export is present with three spreadsheet sheets', () => {
  assert.match(html, /<section class="qa-panel" id="dashboardMonitoring"/);
  assert.match(html, /<div class="qa-panel-header">[\s\S]*MONITOREO Y CONTROL DE PRUEBAS[\s\S]*<\/div>/);
  assert.match(html, /id="dashboardMonitoringExportBtn"/);
  assert.match(html, /worksheet\("Resumen"/);
  assert.match(html, /worksheet\("Cronograma"/);
  assert.match(html, /worksheet\("Desviaciones"/);
  assert.match(html, /const suiteWorksheets = suites\.map/);
  assert.match(html, /suiteSheetName\(suite\.name/);
  assert.match(html, /"Bug ID \/ notas"/);
  assert.match(html, /<select data-monitor-responsible=/);
  assert.match(html, /getDashboardProjectAssignees\(project\)/);
});
