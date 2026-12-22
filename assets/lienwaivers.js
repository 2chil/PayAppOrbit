/* ============================================================
   PayAppOrbit — lien waiver statutory templates (data module)
   ------------------------------------------------------------
   Twelve "statutory" states prescribe a waiver form by statute:
     AZ, CA, FL, GA, MA, MI, MO, MS, NV, TX, UT, WY
   Every other state (and any waiver type without a state-prescribed
   form) uses a standard consensus form marked as non-statutory.

   Statutory citations were checked on 2026-12-23 against the official
   statute text (legislature websites / Justia reproductions). Statutes
   change and forms must be used "substantially" as prescribed — read
   the cited section and have counsel review before signing.

   Placeholders in {{double braces}} are filled by app.js from the
   project + waiver fields. This file is plain data, not legal advice.
   ============================================================ */
(function () {
  'use strict';

  var VERIFIED = '2026-12-23';

  var F = function (def) {
    // form factory: fills defaults
    return {
      title: def.title,
      notice: def.notice || '',
      cite: def.cite,
      url: def.url || '',
      statutory: def.statutory !== false,
      notary: !!def.notary,
      fields: def.fields || null,
      body: def.body || [],
      exceptionsTitle: def.exceptionsTitle || '',
      exceptions: def.exceptions || [],
      signatureLabel: def.signatureLabel || "Claimant's Signature",
      note: def.note || '',
      preSign: def.preSign || ''
    };
  };

  /* ---------- consensus (non-statutory) forms ---------- */
  function consensus(stateName) {
    return {
      'conditional-progress': F({
        statutory: false,
        title: 'CONDITIONAL WAIVER AND RELEASE ON PROGRESS PAYMENT',
        notice: 'NOTICE: THIS IS A CONDITIONAL WAIVER. IT BECOMES EFFECTIVE ONLY WHEN THE CLAIMANT ACTUALLY RECEIVES THE PAYMENT DESCRIBED BELOW. DO NOT RELY ON IT UNTIL PAYMENT HAS CLEARED.',
        cite: 'Standard consensus form — no state-prescribed form identified',
        body: [
          'Upon receipt of a progress payment of {{amount}} from {{customer}}, payable to {{claimant}}, and when that payment has been honored by the bank on which it is drawn, the claimant waives and releases any mechanic\'s lien, construction lien, stop notice, payment bond, and similar statutory or common-law security rights the claimant has against the property, the owner, the customer, and any payment bond surety, for labor, services, equipment and materials furnished to the customer for this project through {{throughDate}}.'
        ],
        exceptionsTitle: 'Exceptions',
        exceptions: [
          'Retention of {{retainage}}.',
          'Extras or change orders not yet paid.',
          'Work performed after {{throughDate}}.',
          'Contract rights, including claims for breach of contract.'
        ],
        note: 'No state-prescribed form for this waiver type in ' + stateName + ' was identified (research date ' + VERIFIED + '). This is a standard consensus form — verify local requirements and have counsel review before signing.'
      }),
      'unconditional-progress': F({
        statutory: false,
        title: 'UNCONDITIONAL WAIVER AND RELEASE ON PROGRESS PAYMENT',
        notice: 'NOTICE: THIS IS AN UNCONDITIONAL WAIVER. IT IS EFFECTIVE WHEN SIGNED, WHETHER OR NOT PAYMENT IS LATER HONORED. DO NOT SIGN IT UNTIL YOU HAVE ACTUALLY RECEIVED THE PAYMENT DESCRIBED BELOW.',
        cite: 'Standard consensus form — no state-prescribed form identified',
        body: [
          'The claimant has received a progress payment of {{amount}} and waives and releases any mechanic\'s lien, construction lien, stop notice, payment bond, and similar statutory or common-law security rights the claimant has against the property, the owner, the customer, and any payment bond surety, for labor, services, equipment and materials furnished to the customer for this project through {{throughDate}}.'
        ],
        exceptionsTitle: 'Exceptions',
        exceptions: [
          'Retention of {{retainage}}.',
          'Extras or change orders not yet paid.',
          'Work performed after {{throughDate}}.',
          'Contract rights, including claims for breach of contract.'
        ],
        note: 'No state-prescribed form for this waiver type in ' + stateName + ' was identified (research date ' + VERIFIED + '). This is a standard consensus form — verify local requirements and have counsel review before signing.'
      }),
      'conditional-final': F({
        statutory: false,
        title: 'CONDITIONAL WAIVER AND RELEASE ON FINAL PAYMENT',
        notice: 'NOTICE: THIS IS A CONDITIONAL WAIVER. IT BECOMES EFFECTIVE ONLY WHEN THE CLAIMANT ACTUALLY RECEIVES THE PAYMENT DESCRIBED BELOW. DO NOT RELY ON IT UNTIL PAYMENT HAS CLEARED.',
        cite: 'Standard consensus form — no state-prescribed form identified',
        body: [
          'Upon receipt of the final payment of {{amount}} from {{customer}}, payable to {{claimant}}, and when that payment has been honored by the bank on which it is drawn, the claimant waives and releases any mechanic\'s lien, construction lien, stop notice, payment bond, and similar statutory or common-law security rights the claimant has against the property, the owner, the customer, and any payment bond surety, for all labor, services, equipment and materials furnished for this project.'
        ],
        exceptionsTitle: 'Exceptions',
        exceptions: [
          'Disputed claims in the amount of {{disputed}}.',
          'Retention of {{retainage}}, if not included in the final payment.'
        ],
        note: 'No state-prescribed form for this waiver type in ' + stateName + ' was identified (research date ' + VERIFIED + '). This is a standard consensus form — verify local requirements and have counsel review before signing.'
      }),
      'unconditional-final': F({
        statutory: false,
        title: 'UNCONDITIONAL WAIVER AND RELEASE ON FINAL PAYMENT',
        notice: 'NOTICE: THIS IS AN UNCONDITIONAL WAIVER. IT IS EFFECTIVE WHEN SIGNED, WHETHER OR NOT PAYMENT IS LATER HONORED. DO NOT SIGN IT UNTIL YOU HAVE ACTUALLY RECEIVED THE PAYMENT DESCRIBED BELOW.',
        cite: 'Standard consensus form — no state-prescribed form identified',
        body: [
          'The claimant has received final payment of {{amount}} and waives and releases any mechanic\'s lien, construction lien, stop notice, payment bond, and similar statutory or common-law security rights the claimant has against the property, the owner, the customer, and any payment bond surety, for all labor, services, equipment and materials furnished for this project.'
        ],
        exceptionsTitle: 'Exceptions',
        exceptions: [
          'Disputed claims in the amount of {{disputed}}.'
        ],
        note: 'No state-prescribed form for this waiver type in ' + stateName + ' was identified (research date ' + VERIFIED + '). This is a standard consensus form — verify local requirements and have counsel review before signing.'
      })
    };
  }

  var NATIONAL_NOTE = 'No state-prescribed statutory lien waiver form was identified for this state (research date ' + VERIFIED + '). Use the standard consensus form and verify any state-specific wording, licensing and notice requirements with counsel.';

  /* ---------- 12 statutory states ---------- */

  var STATES = {};

  /* ---------------- CALIFORNIA ---------------- */
  STATES.CA = {
    name: 'California',
    statutory: true,
    note: 'California prescribes four statutory waiver forms: Cal. Civ. Code §§ 8132 (conditional progress), 8134 (unconditional progress), 8136 (conditional final), 8138 (unconditional final). A waiver that is not substantially in the statutory form is null, void and unenforceable. No notarization.',
    forms: {
      'conditional-progress': F({
        title: 'CONDITIONAL WAIVER AND RELEASE ON PROGRESS PAYMENT',
        notice: 'NOTICE: THIS DOCUMENT WAIVES THE CLAIMANT\'S LIEN, STOP PAYMENT NOTICE, AND PAYMENT BOND RIGHTS EFFECTIVE ON RECEIPT OF PAYMENT. A PERSON SHOULD NOT RELY ON THIS DOCUMENT UNLESS SATISFIED THAT THE CLAIMANT HAS RECEIVED PAYMENT.',
        cite: 'Cal. Civ. Code § 8132',
        url: 'https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=CIV&sectionNum=8132.',
        fields: [
          { label: 'Name of Claimant', value: '{{claimant}}' },
          { label: 'Name of Customer', value: '{{customer}}' },
          { label: 'Job Location', value: '{{property}}' },
          { label: 'Owner', value: '{{owner}}' },
          { label: 'Through Date', value: '{{throughDate}}' }
        ],
        body: [
          'This document waives and releases lien, stop payment notice, and payment bond rights the claimant has for labor and service provided, and equipment and material delivered, to the customer on this job through the Through Date of this document. Rights based upon labor or service provided, or equipment or material delivered, pursuant to a written change order that has been fully executed by the parties prior to the date that this document is signed by the claimant, are waived and released by this document, unless listed as an Exception below. This document is effective only on the claimant\'s receipt of payment from the financial institution on which the following check is drawn:',
          'Maker of Check: {{checkMaker}}',
          'Amount of Check: {{amount}}',
          'Check Payable to: {{checkPayee}}'
        ],
        exceptionsTitle: 'Exceptions — this document does not affect any of the following:',
        exceptions: [
          '(1) Retentions.',
          '(2) Extras for which the claimant has not received payment.',
          '(3) The following progress payments for which the claimant has previously given a conditional waiver and release but has not received payment: None listed.',
          '(4) Contract rights, including (A) a right based on rescission, abandonment, or breach of contract, and (B) the right to recover compensation for work not compensated by the payment.'
        ]
      }),
      'unconditional-progress': F({
        title: 'UNCONDITIONAL WAIVER AND RELEASE ON PROGRESS PAYMENT',
        notice: 'NOTICE TO CLAIMANT: THIS DOCUMENT WAIVES AND RELEASES LIEN, STOP PAYMENT NOTICE, AND PAYMENT BOND RIGHTS UNCONDITIONALLY AND STATES THAT YOU HAVE BEEN PAID FOR GIVING UP THOSE RIGHTS. THIS DOCUMENT IS ENFORCEABLE AGAINST YOU IF YOU SIGN IT, EVEN IF YOU HAVE NOT BEEN PAID. IF YOU HAVE NOT BEEN PAID, USE A CONDITIONAL WAIVER AND RELEASE FORM.',
        cite: 'Cal. Civ. Code § 8134',
        url: 'https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=CIV&sectionNum=8134.',
        fields: [
          { label: 'Name of Claimant', value: '{{claimant}}' },
          { label: 'Name of Customer', value: '{{customer}}' },
          { label: 'Job Location', value: '{{property}}' },
          { label: 'Owner', value: '{{owner}}' },
          { label: 'Through Date', value: '{{throughDate}}' }
        ],
        body: [
          'This document waives and releases lien, stop payment notice, and payment bond rights the claimant has for labor and service provided, and equipment and material delivered, to the customer on this job through the Through Date of this document. Rights based upon labor or service provided, or equipment or material delivered, pursuant to a written change order that has been fully executed by the parties prior to the date that this document is signed by the claimant, are waived and released by this document, unless listed as an Exception below. The claimant has received the following progress payment: {{amount}}'
        ],
        exceptionsTitle: 'Exceptions — this document does not affect any of the following:',
        exceptions: [
          '(1) Retentions.',
          '(2) Extras for which the claimant has not received payment.',
          '(3) Contract rights, including (A) a right based on rescission, abandonment, or breach of contract, and (B) the right to recover compensation for work not compensated by the payment.'
        ]
      }),
      'conditional-final': F({
        title: 'CONDITIONAL WAIVER AND RELEASE ON FINAL PAYMENT',
        notice: 'NOTICE: THIS DOCUMENT WAIVES THE CLAIMANT\'S LIEN, STOP PAYMENT NOTICE, AND PAYMENT BOND RIGHTS EFFECTIVE ON RECEIPT OF PAYMENT. A PERSON SHOULD NOT RELY ON THIS DOCUMENT UNLESS SATISFIED THAT THE CLAIMANT HAS RECEIVED PAYMENT.',
        cite: 'Cal. Civ. Code § 8136',
        url: 'https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=CIV&sectionNum=8136.',
        fields: [
          { label: 'Name of Claimant', value: '{{claimant}}' },
          { label: 'Name of Customer', value: '{{customer}}' },
          { label: 'Job Location', value: '{{property}}' },
          { label: 'Owner', value: '{{owner}}' }
        ],
        body: [
          'This document waives and releases lien, stop payment notice, and payment bond rights the claimant has for labor and service provided, and equipment and material delivered, to the customer on this job. Rights based upon labor or service provided, or equipment or material delivered, pursuant to a written change order that has been fully executed by the parties prior to the date that this document is signed by the claimant, are waived and released by this document, unless listed as an Exception below. This document is effective only on the claimant\'s receipt of payment from the financial institution on which the following check is drawn:',
          'Maker of Check: {{checkMaker}}',
          'Amount of Check: {{amount}}',
          'Check Payable to: {{checkPayee}}'
        ],
        exceptionsTitle: 'Exceptions — this document does not affect any of the following:',
        exceptions: [
          'Disputed claims for extras in the amount of: {{disputed}}'
        ]
      }),
      'unconditional-final': F({
        title: 'UNCONDITIONAL WAIVER AND RELEASE ON FINAL PAYMENT',
        notice: 'NOTICE TO CLAIMANT: THIS DOCUMENT WAIVES AND RELEASES LIEN, STOP PAYMENT NOTICE, AND PAYMENT BOND RIGHTS UNCONDITIONALLY AND STATES THAT YOU HAVE BEEN PAID FOR GIVING UP THOSE RIGHTS. THIS DOCUMENT IS ENFORCEABLE AGAINST YOU IF YOU SIGN IT, EVEN IF YOU HAVE NOT BEEN PAID. IF YOU HAVE NOT BEEN PAID, USE A CONDITIONAL WAIVER AND RELEASE FORM.',
        cite: 'Cal. Civ. Code § 8138',
        url: 'https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=CIV&sectionNum=8138.',
        fields: [
          { label: 'Name of Claimant', value: '{{claimant}}' },
          { label: 'Name of Customer', value: '{{customer}}' },
          { label: 'Job Location', value: '{{property}}' },
          { label: 'Owner', value: '{{owner}}' }
        ],
        body: [
          'This document waives and releases lien, stop payment notice, and payment bond rights the claimant has for all labor and service provided, and equipment and material delivered, to the customer on this job. Rights based upon labor or service provided, or equipment or material delivered, pursuant to a written change order that has been fully executed by the parties prior to the date that this document is signed by the claimant, are waived and released by this document, unless listed as an Exception below. The claimant has been paid in full.'
        ],
        exceptionsTitle: 'Exceptions — this document does not affect any of the following:',
        exceptions: [
          'Disputed claims for extras in the amount of: {{disputed}}'
        ]
      })
    }
  };

  /* ---------------- TEXAS ---------------- */
  var TX_NOTICE = 'NOTICE: This document waives rights unconditionally and states that you have been paid for giving up those rights. It is prohibited for a person to require you to sign this document if you have not been paid the payment amount set forth below. If you have not been paid, use a conditional release form.';
  STATES.TX = {
    name: 'Texas',
    statutory: true,
    note: 'Texas prescribes four statutory waiver forms in Tex. Prop. Code § 53.284 (conditional/unconditional progress at (b)/(c); conditional/unconditional final at (d)/(e)). Unconditional waivers may be required only after payment in good and sufficient funds (§ 53.283).',
    forms: {
      'conditional-progress': F({
        title: 'CONDITIONAL WAIVER AND RELEASE ON PROGRESS PAYMENT',
        cite: 'Tex. Prop. Code § 53.284(b)',
        url: 'https://statutes.capitol.texas.gov/Docs/PR/htm/PR.53.htm',
        fields: [
          { label: 'Project', value: '{{project}}' },
          { label: 'Job No.', value: '{{projectNo}}' }
        ],
        body: [
          'On receipt by the signer of this document of a check from {{checkMaker}} (maker of check) in the sum of {{amount}} payable to {{checkPayee}} (payee or payees of check) and when the check has been properly endorsed and has been paid by the bank on which it is drawn, this document becomes effective to release any mechanic\'s lien right, any right arising from a payment bond that complies with a state or federal statute, any common law payment bond right, any claim for payment, and any rights under any similar ordinance, rule, or statute related to claim or payment rights for persons in the signer\'s position that the signer has on the property of {{owner}} (owner) located at {{property}} (location) to the following extent: {{workDesc}} (job description).',
          'This release covers a progress payment for all labor, services, equipment, or materials furnished to the property or to {{customer}} (person with whom signer contracted) as indicated in the attached statement(s) or progress payment request(s), except for unpaid retention, pending modifications and changes, or other items furnished.',
          'The signer warrants that the signer has already paid or will use the funds received from this progress payment to promptly pay in full all of the signer\'s laborers, subcontractors, materialmen, and suppliers for all work, materials, equipment, or services provided for or to the above referenced project in regard to the attached statement(s) or progress payment request(s).'
        ]
      }),
      'unconditional-progress': F({
        title: 'UNCONDITIONAL WAIVER AND RELEASE ON PROGRESS PAYMENT',
        notice: TX_NOTICE,
        cite: 'Tex. Prop. Code § 53.284(c)',
        url: 'https://statutes.capitol.texas.gov/Docs/PR/htm/PR.53.htm',
        fields: [
          { label: 'Project', value: '{{project}}' },
          { label: 'Job No.', value: '{{projectNo}}' }
        ],
        body: [
          'The signer of this document has been paid and has received a progress payment in the sum of {{amount}} for all labor, services, equipment, or materials furnished to the property or to {{customer}} (person with whom signer contracted) on the property of {{owner}} (owner) located at {{property}} (location) to the following extent: {{workDesc}} (job description). The signer therefore waives and releases any mechanic\'s lien right, any right arising from a payment bond that complies with a state or federal statute, any common law payment bond right, any claim for payment, and any rights under any similar ordinance, rule, or statute related to claim or payment rights for persons in the signer\'s position that the signer has on the above referenced project to the following extent:',
          'This release covers a progress payment for all labor, services, equipment, or materials furnished to the property or to {{customer}} (person with whom signer contracted) as indicated in the attached statement(s) or progress payment request(s), except for unpaid retention, pending modifications and changes, or other items furnished.',
          'The signer warrants that the signer has already paid or will use the funds received from this progress payment to promptly pay in full all of the signer\'s laborers, subcontractors, materialmen, and suppliers for all work, materials, equipment, or services provided for or to the above referenced project in regard to the attached statement(s) or progress payment request(s).'
        ]
      }),
      'conditional-final': F({
        title: 'CONDITIONAL WAIVER AND RELEASE ON FINAL PAYMENT',
        cite: 'Tex. Prop. Code § 53.284(d)',
        url: 'https://statutes.capitol.texas.gov/Docs/PR/htm/PR.53.htm',
        fields: [
          { label: 'Job No.', value: '{{projectNo}}' }
        ],
        body: [
          'On receipt by the signer of this document of a check from {{checkMaker}} (maker of check) in the sum of {{amount}} payable to {{checkPayee}} (payee or payees of check) and when the check has been properly endorsed and has been paid by the bank on which it is drawn, this document becomes effective to release any mechanic\'s lien right, any right arising from a payment bond that complies with a state or federal statute, any common law payment bond right, any claim for payment, and any rights under any similar ordinance, rule, or statute related to claim or payment rights for persons in the signer\'s position that the signer has on the property of {{owner}} (owner) located at {{property}} (location) to the following extent: {{workDesc}} (job description).',
          'This release covers the final payment to the signer for all labor, services, equipment, or materials furnished to the property or to {{customer}} (person with whom signer contracted).',
          'Before any recipient of this document relies on this document, the recipient should verify evidence of payment to the signer.',
          'The signer warrants that the signer has already paid or will use the funds received from this final payment to promptly pay in full all of the signer\'s laborers, subcontractors, materialmen, and suppliers for all work, materials, equipment, or services provided for or to the above referenced project up to the date of this waiver and release.'
        ]
      }),
      'unconditional-final': F({
        title: 'UNCONDITIONAL WAIVER AND RELEASE ON FINAL PAYMENT',
        notice: TX_NOTICE,
        cite: 'Tex. Prop. Code § 53.284(e)',
        url: 'https://statutes.capitol.texas.gov/Docs/PR/htm/PR.53.htm',
        fields: [
          { label: 'Project', value: '{{project}}' },
          { label: 'Job No.', value: '{{projectNo}}' }
        ],
        body: [
          'The signer of this document has been paid in full for all labor, services, equipment, or materials furnished to the property or to {{customer}} (person with whom signer contracted) on the property of {{owner}} (owner) located at {{property}} (location) to the following extent: {{workDesc}} (job description). The signer therefore waives and releases any mechanic\'s lien right, any right arising from a payment bond that complies with a state or federal statute, any common law payment bond right, any claim for payment, and any rights under any similar ordinance, rule, or statute related to claim or payment rights for persons in the signer\'s position.',
          'The signer warrants that the signer has already paid or will use the funds received from this final payment to promptly pay in full all of the signer\'s laborers, subcontractors, materialmen, and suppliers for all work, materials, equipment, or services provided for or to the above referenced project up to the date of this waiver and release.'
        ]
      })
    }
  };

  /* ---------------- FLORIDA ---------------- */
  STATES.FL = {
    name: 'Florida',
    statutory: true,
    note: 'Florida prescribes a progress-payment form and a final-payment form in Fla. Stat. § 713.20(4)–(5). § 713.20(6) says a lienor may not be required to use a different form. The statute does not label them conditional/unconditional: add "conditioned on actual receipt" (conditional) or an acknowledgment of receipt (unconditional). A waiver that is not substantially similar is enforceable by its terms (§ 713.20(8)).',
    forms: {
      'conditional-progress': F({
        title: 'WAIVER AND RELEASE OF LIEN UPON PROGRESS PAYMENT',
        cite: 'Fla. Stat. § 713.20(4)',
        url: 'https://www.flsenate.gov/Laws/Statutes/2025/713.20',
        fields: null,
        body: [
          'The undersigned lienor, in consideration of the sum of {{amount}}, hereby waives and releases its lien and right to claim a lien for labor, services, or materials furnished through {{throughDate}} to {{customer}} on the job of {{owner}} to the following property:',
          '{{property}}',
          'This waiver and release does not cover any retention or labor, services, or materials furnished after the date specified.',
          'This waiver and release is conditioned upon actual receipt of the sum stated above.'
        ]
      }),
      'unconditional-progress': F({
        title: 'WAIVER AND RELEASE OF LIEN UPON PROGRESS PAYMENT',
        cite: 'Fla. Stat. § 713.20(4) (unconditional acknowledgment added under § 713.20(8))',
        url: 'https://www.flsenate.gov/Laws/Statutes/2025/713.20',
        fields: null,
        body: [
          'The undersigned lienor, in consideration of the sum of {{amount}}, hereby waives and releases its lien and right to claim a lien for labor, services, or materials furnished through {{throughDate}} to {{customer}} on the job of {{owner}} to the following property:',
          '{{property}}',
          'This waiver and release does not cover any retention or labor, services, or materials furnished after the date specified.',
          'The undersigned lienor acknowledges actual receipt of the sum stated above.'
        ],
        note: 'Florida has no separately labeled unconditional progress form; this uses the § 713.20(4) statutory text with a receipt acknowledgment. Verify with counsel.'
      }),
      'conditional-final': F({
        title: 'WAIVER AND RELEASE OF LIEN UPON FINAL PAYMENT',
        cite: 'Fla. Stat. § 713.20(5)',
        url: 'https://www.flsenate.gov/Laws/Statutes/2025/713.20',
        fields: null,
        body: [
          'The undersigned lienor, in consideration of the final payment in the amount of {{amount}}, hereby waives and releases its lien and right to claim a lien for labor, services, or materials furnished to {{customer}} on the job of {{owner}} to the following described property:',
          '{{property}}',
          'This waiver and release is conditioned upon actual receipt of the final payment stated above.'
        ]
      }),
      'unconditional-final': F({
        title: 'WAIVER AND RELEASE OF LIEN UPON FINAL PAYMENT',
        cite: 'Fla. Stat. § 713.20(5) (unconditional acknowledgment added under § 713.20(8))',
        url: 'https://www.flsenate.gov/Laws/Statutes/2025/713.20',
        fields: null,
        body: [
          'The undersigned lienor, in consideration of the final payment in the amount of {{amount}}, hereby waives and releases its lien and right to claim a lien for labor, services, or materials furnished to {{customer}} on the job of {{owner}} to the following described property:',
          '{{property}}',
          'The undersigned lienor acknowledges actual receipt of the final payment stated above.'
        ],
        note: 'Florida has no separately labeled unconditional final form; this uses the § 713.20(5) statutory text with a receipt acknowledgment. Verify with counsel.'
      })
    }
  };

  /* ---------------- GEORGIA ---------------- */
  var GA_NOTICE = 'NOTICE: WHEN YOU EXECUTE AND SUBMIT THIS DOCUMENT, YOU SHALL BE CONCLUSIVELY DEEMED TO HAVE WAIVED AND RELEASED ANY AND ALL LIENS AND CLAIMS OF LIENS UPON THE FOREGOING DESCRIBED PROPERTY AND ANY RIGHTS REGARDING ANY LABOR OR MATERIAL BOND REGARDING THE SAID PROPERTY TO THE EXTENT (AND ONLY TO THE EXTENT) SET FORTH ABOVE, EVEN IF YOU HAVE NOT ACTUALLY RECEIVED SUCH PAYMENT, 90 DAYS AFTER THE DATE STATED ABOVE UNLESS YOU FILE AN AFFIDAVIT OF NONPAYMENT PRIOR TO THE EXPIRATION OF SUCH 90 DAY PERIOD. THE FAILURE TO INCLUDE THIS NOTICE LANGUAGE ON THE FORM SHALL RENDER THE FORM UNENFORCEABLE AND INVALID AS A WAIVER AND RELEASE UNDER O.C.G.A. § 44-14-366.';
  var GA_HEAD = 'THE UNDERSIGNED MECHANIC AND/OR MATERIALMAN HAS BEEN EMPLOYED BY {{customer}} (NAME OF CONTRACTOR) TO FURNISH {{workDesc}} (DESCRIBE MATERIALS AND/OR LABOR) FOR THE CONSTRUCTION OF IMPROVEMENTS KNOWN AS {{project}} (TITLE OF THE PROJECT OR BUILDING) WHICH IS LOCATED IN THE CITY OF {{city}}, COUNTY OF {{county}}, AND IS OWNED BY {{owner}} (NAME OF OWNER) AND MORE PARTICULARLY DESCRIBED AS FOLLOWS: {{property}}';
  STATES.GA = {
    name: 'Georgia',
    statutory: true,
    note: 'Georgia prescribes two statutory forms in O.C.G.A. § 44-14-366: an interim waiver and release upon payment (§ 44-14-366(d)) and an unconditional waiver and release upon final payment (§ 44-14-366(e)). The form must be at least 12-point type and carry the statutory NOTICE. Other waiver types have no prescribed form.',
    forms: {
      'conditional-progress': F({
        title: 'WAIVER AND RELEASE OF LIEN AND PAYMENT BOND RIGHTS UPON INTERIM PAYMENT',
        notice: GA_NOTICE,
        cite: 'O.C.G.A. § 44-14-366(d)',
        url: 'https://law.justia.com/codes/georgia/title-44/chapter-14/article-8/part-3/section-44-14-366/',
        fields: null,
        body: [
          GA_HEAD,
          'UPON THE RECEIPT OF THE SUM OF {{amount}}, THE MECHANIC AND/OR MATERIALMAN WAIVES AND RELEASES ANY AND ALL LIENS OR CLAIMS OF LIENS IT HAS UPON THE FOREGOING DESCRIBED PROPERTY OR ANY RIGHTS AGAINST ANY LABOR AND/OR MATERIAL BOND THROUGH THE DATE OF {{throughDate}} (DATE) AND EXCEPTING THOSE RIGHTS AND LIENS THAT THE MECHANIC AND/OR MATERIALMAN MIGHT HAVE IN ANY RETAINED AMOUNTS, ON ACCOUNT OF LABOR OR MATERIALS, OR BOTH, FURNISHED BY THE UNDERSIGNED TO OR ON ACCOUNT OF SAID CONTRACTOR FOR SAID BUILDING OR PREMISES. GIVEN UNDER HAND AND SEAL THIS {{signDate}}.'
        ],
        signatureLabel: 'Mechanic and/or Materialman (Seal)'
      }),
      'unconditional-final': F({
        title: 'WAIVER AND RELEASE OF LIEN AND PAYMENT BOND RIGHTS UPON FINAL PAYMENT',
        notice: GA_NOTICE,
        cite: 'O.C.G.A. § 44-14-366(e)',
        url: 'https://law.justia.com/codes/georgia/title-44/chapter-14/article-8/part-3/section-44-14-366/',
        fields: null,
        body: [
          GA_HEAD,
          'UPON THE RECEIPT OF THE SUM OF {{amount}}, THE MECHANIC AND/OR MATERIALMAN WAIVES AND RELEASES ANY AND ALL LIENS OR CLAIMS OF LIENS IT HAS UPON THE FOREGOING DESCRIBED PROPERTY OR ANY RIGHTS AGAINST ANY LABOR AND/OR MATERIAL BOND ON ACCOUNT OF LABOR OR MATERIALS, OR BOTH, FURNISHED BY THE UNDERSIGNED TO OR ON ACCOUNT OF SAID CONTRACTOR FOR SAID PROPERTY. GIVEN UNDER HAND AND SEAL THIS {{signDate}}.'
        ],
        signatureLabel: 'Mechanic and/or Materialman (Seal)'
      })
    }
  };

  /* ---------------- ARIZONA ---------------- */
  var AZ_NOTICE = 'Notice: This document waives rights unconditionally and states that you have been paid for giving up those rights. This document is enforceable against you if you sign it, even if you have not been paid. If you have not been paid, use a conditional release form.';
  var AZ_WARRANTY = 'The undersigned warrants that he either has already paid or will use the monies he receives from this progress payment to promptly pay in full all of his laborers, subcontractors, materialmen and suppliers for all work, materials, equipment or services provided for or to the above referenced project up to the date of this waiver.';
  STATES.AZ = {
    name: 'Arizona',
    statutory: true,
    note: 'Arizona prescribes four statutory waiver and release forms in A.R.S. § 33-1008(D)(1)–(4). Each unconditional waiver must carry the Notice language in type at least as large as the largest type otherwise on the document.',
    forms: {
      'conditional-progress': F({
        title: 'CONDITIONAL WAIVER AND RELEASE ON PROGRESS PAYMENT',
        cite: 'A.R.S. § 33-1008(D)(1)',
        url: 'https://www.azleg.gov/ars/33/01008.htm',
        fields: [
          { label: 'Project', value: '{{project}}' },
          { label: 'Job No.', value: '{{projectNo}}' }
        ],
        body: [
          'On receipt by the undersigned of a check from {{checkMaker}} (maker of check) in the sum of {{amount}} payable to {{checkPayee}} (payee or payees of check) and when the check has been properly endorsed and has been paid by the bank on which it is drawn, this document becomes effective to release any mechanic\'s lien, any state or federal statutory bond right, any private bond right, any claim for payment and any rights under any similar ordinance, rule or statute related to claim or payment rights for persons in the undersigned\'s position that the undersigned has on the job of {{owner}} (owner) located at {{property}} (job description) to the following extent.',
          'This release covers a progress payment for all labor, services, equipment or materials furnished to the jobsite or to {{customer}} (person with whom undersigned contracted) through {{throughDate}} only and does not cover any retention, pending modifications and changes or items furnished after that date. Before any recipient of this document relies on it, that person should verify evidence of payment to the undersigned.',
          AZ_WARRANTY
        ]
      }),
      'unconditional-progress': F({
        title: 'UNCONDITIONAL WAIVER AND RELEASE ON PROGRESS PAYMENT',
        notice: AZ_NOTICE,
        cite: 'A.R.S. § 33-1008(D)(2)',
        url: 'https://www.azleg.gov/ars/33/01008.htm',
        fields: [
          { label: 'Project', value: '{{project}}' },
          { label: 'Job No.', value: '{{projectNo}}' }
        ],
        body: [
          'The undersigned has been paid and has received a progress payment in the sum of {{amount}} for all labor, services, equipment or material furnished to the jobsite or to {{customer}} (person with whom undersigned contracted) on the job of {{owner}} (owner) located at {{property}} (job description) and does hereby release any mechanic\'s lien, any state or federal statutory bond right, any private bond right, any claim for payment and any rights under any similar ordinance, rule or statute related to claim or payment rights for persons in the undersigned\'s position that the undersigned has on the above referenced project to the following extent.',
          'This release covers a progress payment for all labor, services, equipment or materials furnished to the jobsite or to {{customer}} (person with whom undersigned contracted) through {{throughDate}} only and does not cover any retention, pending modifications and changes or items furnished after that date.',
          AZ_WARRANTY
        ]
      }),
      'conditional-final': F({
        title: 'CONDITIONAL WAIVER AND RELEASE ON FINAL PAYMENT',
        cite: 'A.R.S. § 33-1008(D)(3)',
        url: 'https://www.azleg.gov/ars/33/01008.htm',
        fields: [
          { label: 'Project', value: '{{project}}' },
          { label: 'Job No.', value: '{{projectNo}}' }
        ],
        body: [
          'On receipt by the undersigned of a check from {{checkMaker}} (maker of check) in the sum of {{amount}} payable to {{checkPayee}} (payee or payees of check) and when the check has been properly endorsed and has been paid by the bank on which it is drawn, this document becomes effective to release any mechanic\'s lien, any state or federal statutory bond right, any private bond right, any claim for payment and any rights under any similar ordinance, rule or statute related to claim or payment rights for persons in the undersigned\'s position, the undersigned has on the job of {{owner}} (owner) located at {{property}} (job description).',
          'This release covers the final payment to the undersigned for all labor, services, equipment or materials furnished to the jobsite or to {{customer}} (person with whom undersigned contracted), except for disputed claims in the amount of {{disputed}}.',
          'Before any recipient of this document relies on it, the person should verify evidence of payment to the undersigned.',
          'The undersigned warrants that he either has already paid or will use the monies he receives from this final payment to promptly pay in full all his laborers, subcontractors, materialmen and suppliers for all work, materials, equipment or services provided for or to the above referenced project up to the date of this waiver.'
        ]
      }),
      'unconditional-final': F({
        title: 'UNCONDITIONAL WAIVER AND RELEASE ON FINAL PAYMENT',
        notice: AZ_NOTICE,
        cite: 'A.R.S. § 33-1008(D)(4)',
        url: 'https://www.azleg.gov/ars/33/01008.htm',
        fields: [
          { label: 'Project', value: '{{project}}' },
          { label: 'Job No.', value: '{{projectNo}}' }
        ],
        body: [
          'The undersigned has been paid in full for all labor, services, equipment or material furnished to the jobsite or to {{customer}} (person with whom undersigned contracted) on the job of {{owner}} (owner) located at {{property}} (job description) and does hereby waive and release any right to mechanic\'s lien, any state or federal statutory bond right, any private bond right, any claim for payment and any rights under any similar ordinance, rule or statute related to claim or payment rights for persons in the undersigned\'s position, except for disputed claims for extra work in the amount of {{disputed}}.',
          'The undersigned warrants that he either has already paid or will use the monies he receives from this final payment to promptly pay in full all of his laborers, subcontractors, materialmen and suppliers for all work, materials, equipment or services provided for or to the above referenced project.'
        ]
      })
    }
  };

  /* ---------------- NEVADA ---------------- */
  var NV_NOTICE = 'NOTICE: THIS DOCUMENT WAIVES RIGHTS UNCONDITIONALLY AND STATES THAT YOU HAVE BEEN PAID FOR GIVING UP THOSE RIGHTS. THIS DOCUMENT IS ENFORCEABLE AGAINST YOU IF YOU SIGN IT TO THE EXTENT OF THE PAYMENT AMOUNT OR THE AMOUNT RECEIVED. IF YOU HAVE NOT BEEN PAID, USE A CONDITIONAL RELEASE FORM.';
  STATES.NV = {
    name: 'Nevada',
    statutory: true,
    note: 'Nevada prescribes four statutory forms in NRS 108.2457(5)(a)–(d). Each unconditional waiver must carry the Notice language in type at least as large as the largest type otherwise on the document (NRS 108.2457(5)).',
    forms: {
      'conditional-progress': F({
        title: 'CONDITIONAL WAIVER AND RELEASE UPON PROGRESS PAYMENT',
        cite: 'NRS 108.2457(5)(a)',
        url: 'https://law.justia.com/codes/nevada/chapter-108/statute-108-2457/',
        fields: [
          { label: 'Property Name', value: '{{project}}' },
          { label: 'Property Location', value: '{{property}}' },
          { label: "Undersigned's Customer", value: '{{customer}}' },
          { label: 'Invoice/Payment Application Number', value: '{{appNo}}' },
          { label: 'Payment Amount', value: '{{amount}}' }
        ],
        body: [
          'Upon receipt by the undersigned of a check in the above-referenced Payment Amount payable to the undersigned, and when the check has been properly endorsed and has been paid by the bank on which it is drawn, this document becomes effective to release and the undersigned shall be deemed to waive any notice of lien, any private bond right, any claim for payment and any rights under any similar ordinance, rule or statute related to payment rights that the undersigned has on the above-described Property to the following extent:',
          'This release covers a progress payment for the work, materials or equipment furnished by the undersigned to the Property or to the Undersigned\'s Customer which are the subject of the Invoice or Payment Application, but only to the extent of the Payment Amount or such portion of the Payment Amount as the undersigned is actually paid, and does not cover any retention withheld, any items, modifications or changes pending approval, disputed items and claims, or items furnished that are not paid. Before any recipient of this document relies on it, the recipient should verify evidence of payment to the undersigned. The undersigned warrants that he or she either has already paid or will use the money received from this progress payment promptly to pay in full all laborers, subcontractors, materialmen and suppliers for all work, materials or equipment that are the subject of this waiver and release.'
        ]
      }),
      'unconditional-progress': F({
        title: 'UNCONDITIONAL WAIVER AND RELEASE UPON PROGRESS PAYMENT',
        notice: NV_NOTICE,
        cite: 'NRS 108.2457(5)(b)',
        url: 'https://law.justia.com/codes/nevada/chapter-108/statute-108-2457/',
        fields: [
          { label: 'Property Name', value: '{{project}}' },
          { label: 'Property Location', value: '{{property}}' },
          { label: "Undersigned's Customer", value: '{{customer}}' },
          { label: 'Invoice/Payment Application Number', value: '{{appNo}}' },
          { label: 'Payment Amount', value: '{{amount}}' }
        ],
        body: [
          'The undersigned has been paid and has received a progress payment in the above-referenced Payment Amount for all work, materials and equipment the undersigned furnished to the Customer for the above-described Property and does hereby waive and release any notice of lien, any private bond right, any claim for payment and any rights under any similar ordinance, rule or statute related to payment rights that the undersigned has on the above-described Property to the following extent:',
          'This release covers a progress payment for the work, materials and equipment furnished by the undersigned to the Property or to the Undersigned\'s Customer which are the subject of the Invoice or Payment Application, but only to the extent of the Payment Amount or such portion of the Payment Amount as the undersigned is actually paid, and does not cover any retention withheld, any items, modifications or changes pending approval, disputed items and claims, or items furnished that are not paid. The undersigned warrants that he or she either has already paid or will use the money received from this progress payment promptly to pay in full all laborers, subcontractors, materialmen and suppliers for all work, materials or equipment that are the subject of this waiver and release.'
        ]
      }),
      'conditional-final': F({
        title: 'CONDITIONAL WAIVER AND RELEASE UPON FINAL PAYMENT',
        cite: 'NRS 108.2457(5)(c)',
        url: 'https://law.justia.com/codes/nevada/chapter-108/statute-108-2457/',
        fields: [
          { label: 'Property Name', value: '{{project}}' },
          { label: 'Property Location', value: '{{property}}' },
          { label: "Undersigned's Customer", value: '{{customer}}' },
          { label: 'Invoice/Payment Application Number', value: '{{appNo}}' },
          { label: 'Payment Amount', value: '{{amount}}' },
          { label: 'Amount of Disputed Claims', value: '{{disputed}}' }
        ],
        body: [
          'Upon receipt by the undersigned of a check in the above-referenced Payment Amount payable to the undersigned, and when the check has been properly endorsed and has been paid by the bank on which it is drawn, this document becomes effective to release and the undersigned shall be deemed to waive any notice of lien, any private bond right, any claim for payment and any rights under any similar ordinance, rule or statute related to payment rights that the undersigned has on the above-described Property to the following extent:',
          'This release covers the final payment to the undersigned for all work, materials or equipment furnished by the undersigned to the Property or to the Undersigned\'s Customer and does not cover payment for Disputed Claims, if any. Before any recipient of this document relies on it, the recipient should verify evidence of payment to the undersigned. The undersigned warrants that he or she either has already paid or will use the money received from the final payment promptly to pay in full all laborers, subcontractors, materialmen and suppliers for all work, materials or equipment that are subject of this waiver and release.'
        ]
      }),
      'unconditional-final': F({
        title: 'UNCONDITIONAL WAIVER AND RELEASE UPON FINAL PAYMENT',
        notice: 'NOTICE: THIS DOCUMENT WAIVES RIGHTS UNCONDITIONALLY AND STATES THAT YOU HAVE BEEN PAID FOR GIVING UP THOSE RIGHTS. THIS DOCUMENT IS ENFORCEABLE AGAINST YOU IF YOU SIGN IT, EVEN IF YOU HAVE NOT BEEN PAID. IF YOU HAVE NOT BEEN PAID, USE A CONDITIONAL RELEASE FORM.',
        cite: 'NRS 108.2457(5)(d)',
        url: 'https://law.justia.com/codes/nevada/chapter-108/statute-108-2457/',
        fields: [
          { label: 'Property Name', value: '{{project}}' },
          { label: 'Property Location', value: '{{property}}' },
          { label: "Undersigned's Customer", value: '{{customer}}' },
          { label: 'Invoice/Payment Application Number', value: '{{appNo}}' },
          { label: 'Amount of Disputed Claims', value: '{{disputed}}' }
        ],
        body: [
          'The undersigned has been paid in full for all work, materials and equipment furnished to the Customer for the above-described Property and does hereby waive and release any notice of lien, any private bond right, any claim for payment and any rights under any similar ordinance, rule or statute related to payment rights that the undersigned has on the above-described Property, except for the payment of Disputed Claims, if any, noted above. The undersigned warrants that he or she either has already paid or will use the money received from this final payment promptly to pay in full all laborers, subcontractors, materialmen and suppliers for all work, materials and equipment that are the subject of this waiver and release.'
        ]
      })
    }
  };

  /* ---------------- UTAH ---------------- */
  STATES.UT = {
    name: 'Utah',
    statutory: true,
    note: 'Utah prescribes a conditional progress waiver and release (Utah Code § 38-1a-802(4)(b)) and a "Waiver and Release upon Final Payment" that takes effect once the check is endorsed and paid (§ 38-1a-802(4)(c)). Unconditional progress and unconditional final forms are not prescribed in the statute — use the standard consensus form with counsel review.',
    forms: {
      'conditional-progress': F({
        title: 'UTAH CONDITIONAL WAIVER AND RELEASE UPON PROGRESS PAYMENT',
        cite: 'Utah Code § 38-1a-802(4)(b)',
        url: 'https://le.utah.gov/xcode/Title38/Chapter1a/38-1a-S802.html',
        fields: [
          { label: 'Property Name', value: '{{project}}' },
          { label: 'Property Location', value: '{{property}}' },
          { label: "Undersigned's Customer", value: '{{customer}}' },
          { label: 'Invoice/Payment Application Number', value: '{{appNo}}' },
          { label: 'Payment Amount', value: '{{amount}}' },
          { label: 'Payment Period', value: '{{throughDate}}' }
        ],
        body: [
          'To the extent provided below, this document becomes effective to release and the undersigned is considered to waive any notice of lien or right under Utah Code Ann., Title 38, Chapter 1a, Preconstruction and Construction Liens, or any bond right under Utah Code Ann., Title 14, Contractors\' Bonds, or Section 63G-6a-1103 related to payment rights the undersigned has on the above described Property once:',
          '(1) the undersigned endorses a check in the above referenced Payment Amount payable to the undersigned; and',
          '(2) the check is paid by the depository institution on which it is drawn.',
          'This waiver and release applies to a progress payment for the work, materials, equipment, or a combination of work, materials, and equipment furnished by the undersigned to the Property or to the Undersigned\'s Customer which are the subject of the Invoice or Payment Application, but only to the extent of the Payment Amount. This waiver and release does not apply to any retention withheld; any items, modifications, or changes pending approval; disputed items and claims; or items furnished or invoiced after the Payment Period.',
          'The undersigned warrants that the undersigned either has already paid or will use the money the undersigned receives from this progress payment promptly to pay in full all the undersigned\'s laborers, subcontractors, materialmen, and suppliers for all work, materials, equipment, or combination of work, materials, and equipment that are the subject of this waiver and release.'
        ]
      }),
      'conditional-final': F({
        title: 'UTAH WAIVER AND RELEASE UPON FINAL PAYMENT',
        cite: 'Utah Code § 38-1a-802(4)(c)',
        url: 'https://le.utah.gov/xcode/Title38/Chapter1a/38-1a-S802.html',
        fields: [
          { label: 'Property Name', value: '{{project}}' },
          { label: 'Property Location', value: '{{property}}' },
          { label: "Undersigned's Customer", value: '{{customer}}' },
          { label: 'Invoice/Payment Application Number', value: '{{appNo}}' },
          { label: 'Payment Amount', value: '{{amount}}' }
        ],
        body: [
          'To the extent provided below, this document becomes effective to release and the undersigned is considered to waive any notice of lien or right under Utah Code Ann., Title 38, Chapter 1a, Preconstruction and Construction Liens, or any bond right under Utah Code Ann., Title 14, Contractors\' Bonds, or Section 63G-6a-1103 related to payment rights the undersigned has on the above described Property once:',
          '(1) the undersigned endorses a check in the above referenced Payment Amount payable to the undersigned; and',
          '(2) the check is paid by the depository institution on which it is drawn.',
          'This waiver and release applies to the final payment for the work, materials, equipment, or a combination of work, materials, and equipment furnished by the undersigned to the Property or to the Undersigned\'s Customer.',
          'The undersigned warrants that the undersigned either has already paid or will use the money the undersigned receives from the final payment promptly to pay in full all the undersigned\'s laborers, subcontractors, materialmen, and suppliers for all work, materials, equipment, or combination of work, materials, and equipment that are the subject of this waiver and release.'
        ]
      })
    }
  };

  /* ---------------- MICHIGAN ---------------- */
  var MI_RESIDENTIAL = 'If the improvement is provided to property that is a residential structure and if the owner or lessee of the property or the owner\'s or lessee\'s designee has received a notice of furnishing from me/one of us or if I/we are not required to provide one, and the owner, lessee, or designee has not received this waiver directly from me/one of us, the owner, lessee, or designee may not rely upon it without contacting me/one of us, either in writing, by telephone, or personally, to verify that it is authentic.';
  var MI_WARN = 'DO NOT SIGN BLANK OR INCOMPLETE FORMS. RETAIN A COPY.';
  STATES.MI = {
    name: 'Michigan',
    statutory: true,
    note: 'Michigan prescribes four statutory waiver forms in MCL 570.1115(9): partial unconditional (a), partial conditional (b), full unconditional (c), full conditional (d). A waiver of lien rights in advance of work is invalid (MCL 570.1115(1)). Do not sign blank or incomplete forms; keep a copy.',
    forms: {
      'unconditional-progress': F({
        title: 'PARTIAL UNCONDITIONAL WAIVER',
        cite: 'MCL 570.1115(9)(a)',
        url: 'https://legislature.mi.gov/Laws/MCL?objectName=mcl-570-1115',
        fields: null,
        body: [
          'I/we have a contract with {{customer}} (other contracting party) to provide {{workDesc}} for the improvement to the property described as {{property}}, and by signing this waiver waive my/our construction lien to the amount of {{amount}}, for labor/materials provided through {{throughDate}} (date).',
          'This waiver, together with all previous waivers, if any, does not cover all amounts due to me/us for contract improvement provided through the date shown above. ' + MI_RESIDENTIAL,
          MI_WARN
        ]
      }),
      'conditional-progress': F({
        title: 'PARTIAL CONDITIONAL WAIVER',
        cite: 'MCL 570.1115(9)(b)',
        url: 'https://legislature.mi.gov/Laws/MCL?objectName=mcl-570-1115',
        fields: null,
        body: [
          'I/we have a contract with {{customer}} (other contracting party) to provide {{workDesc}} for the improvement to the property described as: {{property}}, and by signing this waiver waive my/our construction lien to the amount of {{amount}}, for labor/materials provided through {{throughDate}} (date).',
          'This waiver, together with all previous waivers, if any, does not cover all amounts due to me/us for contract improvement provided through the date shown above. This waiver is conditioned on actual payment of the amount shown above. ' + MI_RESIDENTIAL,
          MI_WARN
        ]
      }),
      'unconditional-final': F({
        title: 'FULL UNCONDITIONAL WAIVER',
        cite: 'MCL 570.1115(9)(c)',
        url: 'https://legislature.mi.gov/Laws/MCL?objectName=mcl-570-1115',
        fields: null,
        body: [
          'My/our contract with {{customer}} (other contracting party) to provide {{workDesc}} for the improvement of the property described as: {{property}} has been fully paid and satisfied. By signing this waiver, all my/our construction lien rights against the described property are waived and released. ' + MI_RESIDENTIAL,
          MI_WARN
        ]
      }),
      'conditional-final': F({
        title: 'FULL CONDITIONAL WAIVER',
        cite: 'MCL 570.1115(9)(d)',
        url: 'https://legislature.mi.gov/Laws/MCL?objectName=mcl-570-1115',
        fields: null,
        body: [
          'My/our contract with {{customer}} (other contracting party) to provide {{workDesc}} for the improvement of the property described as: {{property}} has been fully paid and satisfied. By signing this waiver, all my/our construction lien rights against the described property are waived and released. This waiver is conditioned on actual payment of {{amount}}. ' + MI_RESIDENTIAL,
          MI_WARN
        ]
      })
    }
  };

  /* ---------------- MISSISSIPPI ---------------- */
  var MS_HEAD = 'THE UNDERSIGNED MECHANIC AND/OR MATERIALMAN HAS BEEN EMPLOYED BY {{customer}} (NAME OF CONTRACTOR) TO FURNISH {{workDesc}} (DESCRIBE MATERIALS AND/OR LABOR) FOR THE CONSTRUCTION OF IMPROVEMENTS KNOWN AS {{project}} (TITLE OF THE PROJECT OR BUILDING) WHICH IS LOCATED IN THE CITY OF {{city}}, COUNTY OF {{county}}, AND IS OWNED BY {{owner}} (NAME OF OWNER) AND MORE PARTICULARLY DESCRIBED AS FOLLOWS: {{property}}';
  var MS_NOTICE = 'NOTICE: WHEN YOU EXECUTE AND SUBMIT THIS DOCUMENT, YOU SHALL BE CONCLUSIVELY DEEMED TO HAVE BEEN PAID IN FULL THE AMOUNT STATED ABOVE, EVEN IF YOU HAVE NOT ACTUALLY RECEIVED THE PAYMENT, SIXTY (60) DAYS AFTER THE DATE STATED ABOVE UNLESS YOU FILE EITHER AN AFFIDAVIT OF NONPAYMENT OR A CLAIM OF LIEN BEFORE THE EXPIRATION OF THE SIXTY-DAY PERIOD. THE FAILURE TO INCLUDE THIS NOTICE LANGUAGE ON THE FACE OF THE FORM SHALL RENDER THE FORM UNENFORCEABLE AND INVALID AS A WAIVER AND RELEASE UNDER SECTION 85-7-419, MISSISSIPPI CODE OF 1972.';
  STATES.MS = {
    name: 'Mississippi',
    statutory: true,
    note: 'Mississippi prescribes an "Interim Waiver and Release Upon Payment" (Miss. Code Ann. § 85-7-433(1)) and a "Waiver and Release Upon Final Payment" (§ 85-7-433(2)). Both statutory forms must be sworn to before a notary public and carry the statutory NOTICE. Other waiver types have no prescribed form.',
    forms: {
      'conditional-progress': F({
        title: 'INTERIM WAIVER AND RELEASE UPON PAYMENT',
        notice: MS_NOTICE,
        cite: 'Miss. Code Ann. § 85-7-433(1)',
        url: 'https://law.justia.com/codes/mississippi/title-85/chapter-7/article-21/section-85-7-433/',
        notary: true,
        fields: [
          { label: 'State', value: 'STATE OF MISSISSIPPI' },
          { label: 'County', value: 'COUNTY OF {{county}}' }
        ],
        body: [
          MS_HEAD,
          'UPON THE RECEIPT OF THE SUM OF {{amount}}, THE MECHANIC AND/OR MATERIALMAN WAIVES AND RELEASES ANY AND ALL LIENS OR CLAIMS OF LIENS IT HAS UPON THE FOREGOING DESCRIBED PROPERTY OR ANY RIGHTS AGAINST ANY LABOR AND/OR MATERIAL BOND THROUGH THE DATE OF {{throughDate}} (DATE) AND EXCEPTING THOSE RIGHTS AND LIENS THAT THE MECHANIC AND/OR MATERIALMAN MIGHT HAVE IN ANY RETAINED AMOUNTS, ON ACCOUNT OF LABOR OR MATERIALS, OR BOTH, FURNISHED BY THE UNDERSIGNED TO OR ON ACCOUNT OF SAID CONTRACTOR FOR SAID BUILDING OR PREMISES.'
        ],
        signatureLabel: 'Signature'
      }),
      'unconditional-final': F({
        title: 'WAIVER AND RELEASE UPON FINAL PAYMENT',
        notice: MS_NOTICE,
        cite: 'Miss. Code Ann. § 85-7-433(2)',
        url: 'https://law.justia.com/codes/mississippi/title-85/chapter-7/article-21/section-85-7-433/',
        notary: true,
        fields: [
          { label: 'State', value: 'STATE OF MISSISSIPPI' },
          { label: 'County', value: 'COUNTY OF {{county}}' }
        ],
        body: [
          MS_HEAD,
          'UPON THE RECEIPT OF THE SUM OF {{amount}}, THE MECHANIC AND/OR MATERIALMAN WAIVES AND RELEASES ANY AND ALL LIENS OR CLAIMS OF LIENS IT HAS UPON THE FOREGOING DESCRIBED PROPERTY OR ANY RIGHTS AGAINST ANY LABOR AND/OR MATERIAL BOND ON ACCOUNT OF LABOR OR MATERIALS, OR BOTH, FURNISHED BY THE UNDERSIGNED TO OR ON ACCOUNT OF SAID CONTRACTOR FOR SAID PROPERTY.'
        ],
        signatureLabel: 'Signature'
      })
    }
  };

  /* ---------------- WYOMING ---------------- */
  STATES.WY = {
    name: 'Wyoming',
    statutory: true,
    note: 'Wyoming prescribes a single "Lien Waiver" form in W.S. § 29-10-101(b), completed substantially as follows and acknowledged before a notarial officer (the statutory form includes an acknowledgment). It operates as a waiver upon payment received to date, reserving retainage and unpaid work. Other waiver types are not prescribed — standard consensus forms apply with counsel review.',
    forms: {
      'unconditional-progress': F({
        title: 'LIEN WAIVER',
        cite: 'W.S. § 29-10-101(b)',
        url: 'https://statutes.wyoleg.gov/',
        notary: true,
        fields: [
          { label: 'TO', value: '{{customer}}' },
          { label: 'PROJECT', value: '{{project}}' },
          { label: 'FROM', value: '{{claimant}}' },
          { label: 'DATE', value: '{{signDate}}' },
          { label: 'PAYMENT', value: '{{amount}}' }
        ],
        body: [
          'In consideration of the PAYMENT received to date, the undersigned does hereby waive, release, and relinquish any and all claim and/or right of lien against the project and the real property improvements thereto for labor and/or materials furnished for use in construction of the project; provided however, the undersigned reserves all claims and/or rights of lien as to monies withheld as retainage in the amount of {{retainage}}, and any labor and/or materials hereafter furnished for which payment has not yet been made. The undersigned has not been paid the sum of {{disputed}} for work performed and/or materials provided under contract on this project and retains the right to file a lien against the property and pursue any and all actions to recover the full amount due, including any and all equitable claims. The undersigned acknowledges receipt of payment for work performed or materials provided and acknowledges that this waiver may be relied upon by the owner even if the undersigned accepts payment in uncertified funds and such payment is subsequently dishonored or revoked, in which case this lien waiver shall remain in full force and effect. The foregoing waiver shall not apply, however, if payment tendered by the owner is dishonored or revoked.',
          'Note to lien claimant: Signing this form has legal implications. If you have any questions regarding how to complete this form or whether it has been properly completed, you should consult an attorney.'
        ],
        signatureLabel: 'By (subcontractor / materialman / employee)'
      })
    }
  };

  /* ---------------- MASSACHUSETTS ---------------- */
  STATES.MA = {
    name: 'Massachusetts',
    statutory: true,
    note: 'Massachusetts voids most advance lien waivers (M.G.L. c. 254, § 32). The one statutory form is the "Partial Waiver and Subordination of Lien" (§ 32(4)) given by a person who has filed a notice of contract; it waives liens through the payment period on receipt of the stated payment, and reserves retainage, unpaid/pending change orders and disputed claims. There is no statutory final-waiver form.',
    forms: {
      'conditional-progress': F({
        title: 'PARTIAL WAIVER AND SUBORDINATION OF LIEN',
        cite: 'M.G.L. c. 254, § 32(4)',
        url: 'https://malegislature.gov/Laws/GeneralLaws/PartIII/TitleIV/Chapter254/Section32',
        fields: [
          { label: 'COMMONWEALTH OF MASSACHUSETTS', value: 'Date: {{signDate}}' },
          { label: 'County', value: '{{county}} COUNTY' },
          { label: 'Application for Payment No.', value: '{{appNo}}' },
          { label: 'OWNER', value: '{{owner}}' },
          { label: 'CONTRACTOR', value: '{{claimant}}' },
          { label: 'LENDER/MORTGAGEE', value: '{{lender}}' }
        ],
        body: [
          '1. Original Contract Amount: {{line1}}',
          '2. Approved Change Orders: {{line2}}',
          '3. Adjusted Contract Amount: {{line3}} (line 1 plus 2)',
          '4. Completed to Date: {{line4}}',
          '5. Less Retainage: {{line5}}',
          '6. Total Payable to Date: {{line6}} (line 4 less line 5)',
          '7. Less Previous Payments: {{line7}}',
          '8. Current Amount Due: {{line8}} (line 6 less line 7)',
          '9. Pending Change Orders: {{pendingCo}}',
          '10. Disputed Claims: {{disputed}}',
          'The undersigned who has a contract with {{customer}} for furnishing labor or materials or both labor and materials or rental equipment, appliances or tools for the erection, alteration, repair or removal of a building or structure or other improvement of real property known and identified as {{project}} located in {{city}}, {{county}} County, Commonwealth of Massachusetts and owned by {{owner}}, upon receipt of {{amount}} in payment of an invoice/requisition/application for payment dated {{signDate}} does hereby:',
          '(a) waive any and all liens and right of lien on such real property for labor or materials, or both labor and materials, or rental equipment, appliances or tools, performed or furnished through the following date: {{throughDate}} (payment period), except for retainage, unpaid agreed or pending change orders, and disputed claims as stated above; and',
          '(b) subordinate any and all liens and right of lien to secure payment for such unpaid, agreed or pending change orders and disputed claims, and such further labor or materials, or both labor and materials, or rental equipment, appliances or tools, except for retainage, performed or furnished at any time through the twenty-fifth day after the end of the above payment period, to the extent of the amount actually advanced by the above lender/mortgagee through such twenty-fifth day.',
          'Signed under the penalties of perjury this {{signDate}}.',
          'The giving of a partial waiver and subordination of lien by any contractor under this section shall not affect the lien rights of any other person claiming a lien under any section of this chapter.'
        ],
        signatureLabel: 'Signature'
      })
    }
  };

  /* ---------------- MISSOURI ---------------- */
  STATES.MO = {
    name: 'Missouri',
    statutory: true,
    note: 'Missouri prescribes one statutory form: the "Unconditional Final Lien Waiver for Residential Real Property" (Mo. Rev. Stat. § 429.016.27). It applies to mechanic\'s liens on residential real property (not owner-occupied repair/remodel of four units or less, § 429.013). Partial and conditional waivers are allowed but have no prescribed form (§ 429.016.25); commercial waivers follow the contract.',
    forms: {
      'unconditional-final': F({
        title: 'UNCONDITIONAL FINAL LIEN WAIVER FOR RESIDENTIAL REAL PROPERTY',
        cite: 'Mo. Rev. Stat. § 429.016.27',
        url: 'https://revisor.mo.gov/main/OneSection.aspx?section=429.016',
        fields: null,
        body: [
          'Claimant (provide legal name and address of Claimant) hereby fully, finally, and unconditionally waives and releases any right to assert or enforce a mechanic\'s lien claim against the residential real property identified below for all work performed by Claimant prior to the date set forth below and for any work hereafter performed by or on behalf of Claimant under any agreements executed by Claimant prior to said date set forth below:',
          '{{property}} (Provide legal description of the Property)',
          'Claimant\'s legal name: {{claimant}}    Signature: ____________________    Date signed: {{signDate}}',
          'Name of person executing this waiver: {{signerName}}    Title or position: {{signerTitle}}',
          'Address: {{contractorAddress}}    Telephone: {{contractorPhone}}'
        ],
        signatureLabel: 'Signature'
      })
    }
  };

  /* ---------- other states (consensus) ---------- */
  var OTHER = [
    ['AL', 'Alabama'], ['AK', 'Alaska'], ['AR', 'Arkansas'], ['CO', 'Colorado'], ['CT', 'Connecticut'],
    ['DE', 'Delaware'], ['DC', 'District of Columbia'], ['HI', 'Hawaii'], ['ID', 'Idaho'], ['IL', 'Illinois'],
    ['IN', 'Indiana'], ['IA', 'Iowa'], ['KS', 'Kansas'], ['KY', 'Kentucky'], ['LA', 'Louisiana'],
    ['ME', 'Maine'], ['MD', 'Maryland'], ['MN', 'Minnesota'], ['MT', 'Montana'], ['NE', 'Nebraska'],
    ['NH', 'New Hampshire'], ['NJ', 'New Jersey'], ['NM', 'New Mexico'], ['NY', 'New York'], ['NC', 'North Carolina'],
    ['ND', 'North Dakota'], ['OH', 'Ohio'], ['OK', 'Oklahoma'], ['OR', 'Oregon'], ['PA', 'Pennsylvania'],
    ['RI', 'Rhode Island'], ['SC', 'South Carolina'], ['SD', 'South Dakota'], ['TN', 'Tennessee'], ['VT', 'Vermont'],
    ['VA', 'Virginia'], ['WA', 'Washington'], ['WV', 'West Virginia'], ['WI', 'Wisconsin']
  ];

  var ALL_TYPES = ['conditional-progress', 'unconditional-progress', 'conditional-final', 'unconditional-final'];
  var TYPE_LABELS = {
    'conditional-progress': 'Conditional — Progress',
    'unconditional-progress': 'Unconditional — Progress',
    'conditional-final': 'Conditional — Final',
    'unconditional-final': 'Unconditional — Final'
  };

  OTHER.forEach(function (pair) {
    var code = pair[0], name = pair[1];
    var forms = consensus(name);
    STATES[code] = {
      name: name,
      statutory: false,
      note: NATIONAL_NOTE,
      forms: forms
    };
  });

  // Fill in missing types of statutory states with consensus forms (non-statutory)
  Object.keys(STATES).forEach(function (code) {
    var st = STATES[code];
    ALL_TYPES.forEach(function (type) {
      if (!st.forms[type]) {
        var c = consensus(st.name);
        var f = c[type];
        f.note = 'No state-prescribed form for this waiver type in ' + st.name + ' (research date ' + VERIFIED + '). Standard consensus form — verify local requirements and have counsel review before signing.';
        st.forms[type] = f;
      }
    });
  });

  window.LIEN_WAIVER_DATA = {
    verified: VERIFIED,
    types: ALL_TYPES,
    typeLabels: TYPE_LABELS,
    states: STATES,
    disclaimer: 'Lien waiver templates are provided for convenience only and are not legal advice. Lien, bond and notice laws vary by state and change over time. Read the cited statute, confirm the required wording, signatory and notarization, and have counsel review before signing or relying on any waiver.'
  };
})();
