(function(root){
  'use strict';
  function exclusion(text){
    const value=String(text||'').normalize('NFKC').replace(/\bF\s*e\s*d\s*E\s*x\b/gi,'FedEx').replace(/\s+/g,' ');
    const service=/\bFedEx\s*(?:Ground|Express|Home\s*Delivery|International|Tracking|2\s*Day|Priority|Standard|Smart\s*Post|Economy)\b/i;
    const instruction=/\bShip(?:ped)?\s+(?:(?:with|via|by)\s+)?FedEx\s+(?:ONLY\b|label\b|service\b)/i;
    if(service.test(value)||instruction.test(value))return 'Excluded: FedEx shipping label. FedEx labels are not included in this print batch.';
    return '';
  }
  root.GPOPCarrierPolicy={exclusion};
})(globalThis);
