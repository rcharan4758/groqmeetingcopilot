// Lightweight prefilter, not a classifier. Manual "Answer latest" always bypasses it.
export function likelyQuestion(text:string,personal=false):boolean {
  const t=text.trim();
  if(!t||/^(?:\[.*?\]|\(.*?\))$/.test(t))return false;
  if(personal)return true;
  return /^(?:please\s+)?(?:design|implement|solve|compare|find|write|reverse|merge|define|discuss)\b/i.test(t)||/\?|\b(?:who|what|when|where|why|how|which|can you|could you|would you|will you|do you|did you|are you|have you|were you|is it|tell me|tell us|walk (?:me|us) through|explain|describe|share your|give (?:me|us)|talk about|introduce yourself|thoughts on|your experience|your approach|your role|your thoughts|any questions|hello|hi|hey|good morning|good afternoon)\b/i.test(t);
}
