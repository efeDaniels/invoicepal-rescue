# Production checklist for an AI-built web app

A reusable list for deciding whether an app made with an AI tool is ready for paying customers.
It comes from the InvoicePal audit: each item is either something that app got wrong, or
something that was tested and found sound. The finding ID in brackets links the item to
[AUDIT.md](AUDIT.md), where the evidence is.

How to use it: check each item by **doing the test**, not by reading the code or asking the AI
whether it is done. Mark it ✅ pass, ❌ fail or ➖ does not apply, and keep the evidence
(a screenshot, a command's output, a file and line).

## 1. Can one customer reach another customer's data?

- [ ] Create two accounts. Signed in as the second, try to read, change and delete the first
      one's records through the API, not just the screens. Every attempt is refused.
- [ ] Do the same with no account at all.
- [ ] Anything shared by public link cannot be guessed, shows nothing but the shared item, and
      stops working when sharing is turned off.
- [ ] No secret key is in the app's JavaScript or in the repository's history.
- [ ] Text typed into any field is displayed as text, never run as code.

InvoicePal passed all five as generated. Test them anyway, and write down the result either way:
a clean result is part of the report.

## 2. Accounts

- [ ] A user who forgets their password can get back in without contacting you. [SEC-01]
- [ ] Password rules are enforced by the server, not only by the form. Try to create an account
      with a weak password by calling the API directly. [SEC-02]
- [ ] Sign-up, sign-in and password-reset emails are actually delivered, from an email provider
      you control, to an address outside your team.
- [ ] You know what limits repeated wrong passwords and mass sign-ups, and you have seen the
      limit work on the hosted service.
- [ ] Sign-up does not tell a stranger whether an email address already has an account. [SEC-05]

## 3. Money and numbers

- [ ] Amounts are calculated in whole cents (or another exact method), not with ordinary decimal
      numbers. Test many combinations against exact arithmetic, not three examples. [REL-01]
- [ ] A document already sent to a customer never changes when a setting changes: currency,
      tax rate, business name. [DATA-01]
- [ ] Totals are still right when there is a lot of data. Create more than 1,000 records and
      compare the total on screen with the total in the database. [REL-03]
- [ ] Finished records (a paid invoice, a completed order) cannot be silently edited or
      deleted. [DATA-03]

## 4. Data safety

- [ ] There is a backup, taken automatically, stored somewhere other than the database.
- [ ] **You have restored it once**, into an empty database, and compared the result with the
      original. A backup that has never been restored is a hope, not a backup. [DATA-02]
- [ ] The restore is repeated after every change to the database's structure. In this project a
      later change broke a restore that had passed earlier.
- [ ] Every change to the database is a file in the repository that can be applied to a test
      copy first. Nothing is pasted into a web console by hand. [DATA-04]
- [ ] The database itself refuses nonsense (an end date before a start date, a negative price,
      a blank required field), not just the form. [DATA-05]
- [ ] Text fields and lists have size limits, so one account cannot fill your storage. [SEC-03]
- [ ] You can export one customer's data and delete one customer's account on request, and the
      steps are written down. [DATA-06]

## 5. When things go wrong

- [ ] Turn the network off and use the app. It says plainly that it cannot connect. It does not
      show zeros, empty lists or raw error text as if they were real. [REL-04]
- [ ] If the server never answers, the app gives up after a set time and offers a retry.
- [ ] If part of a page fails to load, the rest does not quietly show wrong values (a wrong
      currency, a default name). [REL-02]
- [ ] Two clicks on a save button create one record. [REL-05]
- [ ] A crash on one screen shows a message and a way forward, not a blank page. [REL-06]
- [ ] A failed save keeps what the user typed.

## 6. Knowing it works, and knowing when it breaks

- [ ] There are automated tests for the two things that must never break: who can see whose
      data, and how the numbers are calculated. [OPS-01]
- [ ] Prove the tests can fail: switch one protection off on purpose and watch tests go red.
- [ ] The tests run automatically on every change, and you have seen a run pass on the service
      that runs them.
- [ ] Something tells you when the app is down or throwing errors, before a customer does. [OPS-02]
- [ ] There is a written procedure for deploying, undoing a deploy, and restoring data, and its
      steps have actually been run. [OPS-03]
- [ ] After each deploy, someone signs in on the live site. In this project the first live
      upload could not reach its database, and only a real sign-in showed it.

## 7. Hosting and cost

- [ ] The hosting plan allows commercial use. [OPS-03]
- [ ] You know each free plan's limit and what happens when it is reached: paused, read-only,
      or a bill.
- [ ] Nothing will pause from inactivity without you knowing.
- [ ] Browser security headers are set, and the app still works with them on. [SEC-06]
- [ ] Private pages are kept out of search engines. [SEC-04]

## 8. Using it

- [ ] Every page works at phone width with no sideways scrolling.
- [ ] Text and buttons pass a contrast check. Run an automated accessibility tool on every
      page, phone and desktop. [UX-01]
- [ ] Every screen can be used with the keyboard alone, including dialogs. [UX-02]
- [ ] Links and buttons are large enough to tap. [UX-03]

## 9. Before you call it done

- [ ] Every fix was tested again after all the fixes were in, not just when it was made.
- [ ] Every speed improvement was measured before and after. In this project one "improvement"
      made pages slower and was withdrawn. [PERF-01]
- [ ] There is a written list of what was not fixed and why.
- [ ] Everything that could only be checked on the live service has been checked there, or is
      listed as not verified.
