import { Link } from 'react-router-dom';
import { DUE_SOON_DAYS, GRACE_DAYS } from '../domain/status';
import { RISK_APPETITE } from '../domain/risk';
import { PageHead, Section } from '../ui/components';

export default function About() {
  return (
    <>
      <PageHead kicker="Method" title="How Control Tower works">
        A compliance program is only as good as its evidence. This tool treats every score as a calculation
        over evidence and test records, so nobody can mark a control green by hand.
      </PageHead>

      <div className="grid-12">
        <div className="span-7">
          <Section title="Control status">
            <dl className="kv">
              <dt>Implemented</dt>
              <dd>
                Every linked evidence item is valid, the latest test is within the control's test cadence, and
                it passed without exceptions.
              </dd>
              <dt>Partial</dt>
              <dd>
                Something is lapsing: an item is past its refresh date, an item expired, the test is overdue
                or missing, or the latest test found exceptions or failed.
              </dd>
              <dt>Not implemented</dt>
              <dd>No evidence is linked, or every linked item has expired.</dd>
              <dt>Not applicable</dt>
              <dd>Scoped out with a written justification; excluded from every score.</dd>
            </dl>
            <p className="prose" style={{ marginTop: 12 }}>
              Evidence is "due soon" {DUE_SOON_DAYS} days before its refresh date, "stale" once past it, and
              "expired" at its hard expiry date (or {GRACE_DAYS} days after the refresh date when none is
              set).
            </p>
          </Section>

          <Section title="Readiness scores">
            <p className="prose">
              A requirement scores the average of its mapped controls (Implemented 1, Partial 0.5, Not
              implemented 0). A requirement with no mapped control scores 0 and is listed as a gap.
              Requirements scoped out (the HIPAA clearinghouse specification, ISO controls excluded in the
              Statement of Applicability) are left out. A HIPAA addressable specification can be met by a
              documented alternative measure, as 45 CFR 164.306(d)(3) allows; required specifications cannot.
            </p>
          </Section>

          <Section title="Risk">
            <p className="prose">
              Score = likelihood x impact on a 5 x 5 grid. The target residual assumes linked controls work.
              The current residual slides back toward inherent in proportion to how far those controls fall
              short. Appetite is {RISK_APPETITE}; anything above it needs CEO sign-off.
            </p>
          </Section>

          <Section title="Gap priority">
            <p className="prose">
              Priority = exposure x (1 + requirements supported / 10) / effort. Exposure is the highest
              current residual risk linked to the control. Effort is 1 for refresh work, 2 for test
              remediation, 3 for building the control.
            </p>
          </Section>
        </div>
        <div className="span-5">
          <Section title="Roles">
            <dl className="kv">
              <dt>Compliance Admin</dt>
              <dd>Runs the program. Cannot test a control they own (segregation of duties).</dd>
              <dt>Control Owner</dt>
              <dd>Keeps evidence current for their own controls and answers requests assigned to them.</dd>
              <dt>External Auditor</dt>
              <dd>Read-only. Raises requests, comments, and is the only role that can accept a response.</dd>
            </dl>
            <p className="prose" style={{ marginTop: 12 }}>
              These rules live in the domain layer and are checked on every write, not just by hiding buttons.
            </p>
          </Section>

          <Section title="Your data">
            <p className="prose">
              Everything is stored in this browser with IndexedDB, including attached files. No server, no
              analytics, no third-party requests. Tabs talk to each other with BroadcastChannel. Cedarline
              Health and everyone in it are fictional.
            </p>
          </Section>

          <Section title="Try this">
            <ol className="prose" style={{ paddingLeft: 18 }}>
              <li>
                Open <Link to="/controls/CL-AC-03">CL-AC-03</Link>, refresh its expired evidence, and watch
                its status and the SOC 2 score change.
              </li>
              <li>Set "View as of" to +90 days to see what lapses next quarter.</li>
              <li>Open the auditor in a second tab from the side menu and raise a request.</li>
              <li>
                On the <Link to="/log">activity log</Link>, alter an entry and verify.
              </li>
            </ol>
          </Section>
        </div>
      </div>
    </>
  );
}
