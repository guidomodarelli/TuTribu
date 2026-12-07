// @vitest-environment jsdom
/** Exercises actual session storage metadata boundaries without source-text checks or platform mocks. @module messaging-connections-intent-store-tests */
import {randomUUID} from "node:crypto";
import {beforeEach,describe,expect,it} from "vitest";
import {createMessagingConnectionsIntentStore} from "@/lib/messaging/messaging-connections-intent-store";
import {MESSAGING_CONNECTIONS_INTENT_STORAGE_PREFIX,MESSAGING_CONNECTION_HISTORY_LIMIT} from "@/src/modules/messaging/constants/messaging-connections-browser";
import type {MessagingConnectionsPendingIntent} from "@/src/modules/messaging/application/ports/messaging-connections-intent-store";

describe("connection intent metadata storage",()=>{
  beforeEach(()=>window.sessionStorage.clear());
  it.each(["suspend_messaging_connection","disconnect_messaging_connection"] as const)("should retain $0 original lifecycle UUID/CAS without configuration, credentials or dependency claims",(type)=>{
    const store=createMessagingConnectionsIntentStore(),viewerId=randomUUID(),original={connectionId:randomUUID(),expectedVersion:5},intent=type==="suspend_messaging_connection"?{type,operationId:randomUUID(),original:{...original,reason:"suspected_compromise" as const}}:{type,operationId:randomUUID(),original};
    expect(store.write(viewerId,"synthetic",intent)).toBe(true);expect(store.read(viewerId,"synthetic")).toEqual(intent);expect(store.archive(viewerId,"synthetic",intent)).toBe(true);expect(store.history(viewerId,"synthetic")).toEqual([intent]);
    expect(store.write(viewerId,"synthetic",{...intent,original:{...intent.original,dependenciesResolved:true}} as unknown as typeof intent)).toBe(false);expect(store.read(viewerId,"synthetic")).toEqual(intent);
  });
  it("should reject an unknown suspension reason and stale configuration-bearing lifecycle reference",()=>{
    const store=createMessagingConnectionsIntentStore(),viewerId=randomUUID(),key=`${MESSAGING_CONNECTIONS_INTENT_STORAGE_PREFIX}:${viewerId}:synthetic`,original={connectionId:randomUUID(),expectedVersion:5};
    for(const payload of[{type:"suspend_messaging_connection",operationId:randomUUID(),original:{...original,reason:"provider_raw_failure"}},{type:"disconnect_messaging_connection",operationId:randomUUID(),original:{...original,configurationVersion:2}}]){window.sessionStorage.setItem(key,JSON.stringify(payload));expect(store.read(viewerId,"synthetic")).toBeNull();expect(window.sessionStorage.getItem(key)).toBeNull();}
  });
  it("should store only the original reference under exact viewer and tribe and clear only that scope",()=>{
    const store=createMessagingConnectionsIntentStore(),viewerId=randomUUID(),operationId=randomUUID(),intent={type:"save_messaging_credentials" as const,operationId};expect(store.write(viewerId,"synthetic",intent)).toBe(true);expect(store.read(viewerId,"synthetic")).toEqual(intent);expect(store.read(randomUUID(),"synthetic")).toBeNull();expect(store.read(viewerId,"other")).toBeNull();expect(store.write(viewerId,"other",{...intent,operationId:randomUUID()})).toBe(true);expect(store.write(viewerId,"synthetic",null)).toBe(true);expect(store.read(viewerId,"synthetic")).toBeNull();expect(store.read(viewerId,"other")).not.toBeNull();
  });
  it("should reject corrupted or credential-bearing browser metadata and remove the unusable owned entry",()=>{
    const store=createMessagingConnectionsIntentStore(),viewerId=randomUUID(),key=`${MESSAGING_CONNECTIONS_INTENT_STORAGE_PREFIX}:${viewerId}:synthetic`;
    window.sessionStorage.setItem(key,JSON.stringify({type:"save_messaging_credentials",operationId:randomUUID(),apiKey:randomUUID()}));expect(store.read(viewerId,"synthetic")).toBeNull();expect(window.sessionStorage.getItem(key)).toBeNull();
    window.sessionStorage.setItem(key,"{broken");expect(store.read(viewerId,"synthetic")).toBeNull();expect(window.sessionStorage.getItem(key)).toBeNull();
  });
  it.each([["history","-history"],["diagnostics","-diagnostic"]] as const)("should drop an unreadable %s list instead of blocking every reload",(method,suffixHint)=>{
    const store=createMessagingConnectionsIntentStore(),viewerId=randomUUID(),prefix=`${MESSAGING_CONNECTIONS_INTENT_STORAGE_PREFIX}:${viewerId}:synthetic`;
    // Seed through the store so the exact owned key is used, then corrupt it in place.
    if(method==="history")expect(store.archive(viewerId,"synthetic",{type:"save_messaging_credentials",operationId:randomUUID()})).toBe(true);
    else expect(store.writeDiagnostic(viewerId,"synthetic",{operationId:randomUUID(),connectionId:randomUUID(),configurationVersion:1,channel:"email"})).toBe(true);
    const ownedKey=Object.keys(window.sessionStorage).find((key)=>key.startsWith(prefix)&&key!==prefix);
    expect(ownedKey,suffixHint).toBeDefined();
    for(const corrupt of["{broken",JSON.stringify([{operationId:"not-a-uuid"}])]){
      window.sessionStorage.setItem(ownedKey!,corrupt);
      expect(store[method](viewerId,"synthetic")).toEqual([]);expect(window.sessionStorage.getItem(ownedKey!)).toBeNull();
    }
  });
  it("should retain the original credential-check type without storing its connection or input",()=>{
    const store=createMessagingConnectionsIntentStore(),viewerId=randomUUID(),intent={type:"validate_messaging_connection" as const,operationId:randomUUID()};expect(store.write(viewerId,"synthetic",intent)).toBe(true);expect(store.read(viewerId,"synthetic")).toEqual(intent);expect(JSON.parse(window.sessionStorage.getItem(`${MESSAGING_CONNECTIONS_INTENT_STORAGE_PREFIX}:${viewerId}:synthetic`)!)).toEqual(intent);
  });

  it("should preserve only replayable public original fields and reject any credential in an original payload",()=>{
    const store=createMessagingConnectionsIntentStore(),viewerId=randomUUID(),operationId=randomUUID(),intent={type:"configure_messaging_connection" as const,operationId,original:{connectionId:randomUUID(),configurationVersion:2,expectedVersion:4,channel:"whatsapp" as const,senderId:"sender-original",templateId:"template-original",templateLanguage:"es"}};
    expect(store.write(viewerId,"synthetic",intent)).toBe(true);expect(store.read(viewerId,"synthetic")).toEqual(intent);
    const key=`${MESSAGING_CONNECTIONS_INTENT_STORAGE_PREFIX}:${viewerId}:synthetic`;window.sessionStorage.setItem(key,JSON.stringify({type:"save_messaging_credentials",operationId,original:{name:"Original",apiKey:randomUUID()}}));expect(store.read(viewerId,"synthetic")).toBeNull();expect(window.sessionStorage.getItem(key)).toBeNull();
  });

  it("should archive an original without clearing pending or losing its public fields and scope",()=>{
    const store=createMessagingConnectionsIntentStore(),viewerId=randomUUID(),intent={type:"save_messaging_credentials" as const,operationId:randomUUID(),original:{name:"Nombre original"}};expect(store.write(viewerId,"synthetic",intent)).toBe(true);expect(store.archive(viewerId,"synthetic",intent)).toBe(true);expect(store.read(viewerId,"synthetic")).toEqual(intent);expect(store.history(viewerId,"synthetic")).toEqual([intent]);expect(store.archive(viewerId,"synthetic",intent)).toBe(true);expect(store.history(viewerId,"synthetic")).toHaveLength(1);expect(store.history(randomUUID(),"synthetic")).toEqual([]);expect(store.history(viewerId,"other")).toEqual([]);
  });

  it("should refuse another archive when history is full without silently dropping an older original",()=>{
    const store=createMessagingConnectionsIntentStore(),viewerId=randomUUID(),originals=Array.from({length:MESSAGING_CONNECTION_HISTORY_LIMIT},()=>({type:"save_messaging_credentials" as const,operationId:randomUUID()}));for(const original of originals)expect(store.archive(viewerId,"synthetic",original)).toBe(true);expect(store.archive(viewerId,"synthetic",{type:"save_messaging_credentials",operationId:randomUUID()})).toBe(false);expect(store.history(viewerId,"synthetic")).toEqual(originals);
  });

  it("should retain an issued diagnostic observation without a destination, code, key or mutation permission",()=>{
    const store=createMessagingConnectionsIntentStore(),viewerId=randomUUID(),reference={operationId:randomUUID(),connectionId:randomUUID(),configurationVersion:2,channel:"email" as const};expect(store.writeDiagnostic(viewerId,"synthetic",reference)).toBe(true);expect(store.diagnostic(viewerId,"synthetic")).toEqual(reference);expect(store.diagnostic(randomUUID(),"synthetic")).toBeNull();expect(store.read(viewerId,"synthetic")).toBeNull();expect(store.writeDiagnostic(viewerId,"synthetic",null)).toBe(true);expect(store.diagnostic(viewerId,"synthetic")).toBeNull();
  });

  it("should preserve previous issued references across A to B to A selection without saving a destination or code",()=>{
    const store=createMessagingConnectionsIntentStore(),viewerId=randomUUID(),first={operationId:randomUUID(),connectionId:randomUUID(),configurationVersion:2,channel:"email" as const},second={...first,operationId:randomUUID(),channel:"sms" as const};
    expect(store.writeDiagnostic(viewerId,"synthetic",first)).toBe(true);expect(store.writeDiagnostic(viewerId,"synthetic",second)).toBe(true);expect(store.diagnostics(viewerId,"synthetic")).toEqual([first,second]);expect(store.diagnostic(viewerId,"synthetic")).toEqual(second);expect(store.writeDiagnostic(viewerId,"synthetic",first)).toBe(true);expect(store.diagnostic(viewerId,"synthetic")).toEqual(first);expect(store.diagnostics(viewerId,"synthetic")).toEqual([second,first]);expect(store.diagnostics(randomUUID(),"synthetic")).toEqual([]);expect(store.diagnostics(viewerId,"other")).toEqual([]);
  });

  it("should keep a legacy single diagnostic reference readable and refuse a full history without losing an earlier emission",()=>{
    const store=createMessagingConnectionsIntentStore(),viewerId=randomUUID(),reference={operationId:randomUUID(),connectionId:randomUUID(),configurationVersion:2,channel:"email" as const},key=`${MESSAGING_CONNECTIONS_INTENT_STORAGE_PREFIX}:${viewerId}:synthetic:diagnostic`;
    window.sessionStorage.setItem(key,JSON.stringify(reference));expect(store.diagnostics(viewerId,"synthetic")).toEqual([reference]);for(let index=1;index<MESSAGING_CONNECTION_HISTORY_LIMIT;index+=1)expect(store.writeDiagnostic(viewerId,"synthetic",{...reference,operationId:randomUUID()})).toBe(true);const originals=store.diagnostics(viewerId,"synthetic");expect(store.writeDiagnostic(viewerId,"synthetic",{...reference,operationId:randomUUID()})).toBe(false);expect(store.diagnostics(viewerId,"synthetic")).toEqual(originals);expect(originals).toContainEqual(reference);
  });
  it("should reject private diagnostic metadata without replacing the previously retained reference",()=>{
    const store=createMessagingConnectionsIntentStore(),viewerId=randomUUID(),reference={operationId:randomUUID(),connectionId:randomUUID(),configurationVersion:2,channel:"email" as const};expect(store.writeDiagnostic(viewerId,"synthetic",reference)).toBe(true);expect(store.writeDiagnostic(viewerId,"synthetic",{...reference,operationId:randomUUID(),recipient:"private@example.test",verificationCode:"123456"} as typeof reference)).toBe(false);expect(store.diagnostics(viewerId,"synthetic")).toEqual([reference]);
  });
  it("should preserve an activation's original candidate and CAS without permitting a client readiness claim",()=>{
    const store=createMessagingConnectionsIntentStore(),viewerId=randomUUID(),intent={type:"activate_messaging_connection" as const,operationId:randomUUID(),original:{connectionId:randomUUID(),configurationVersion:2,expectedVersion:4}};expect(store.write(viewerId,"synthetic",intent)).toBe(true);expect(store.read(viewerId,"synthetic")).toEqual(intent);expect(store.write(viewerId,"synthetic",{...intent,original:{...intent.original,ready:true}} as typeof intent)).toBe(false);expect(store.read(viewerId,"synthetic")).toEqual(intent);
  });
  it.each(["diagnose_messaging_connection","verify_messaging_diagnostic"] as const)("should keep the dispatch instant of a pending %s so its absence wait survives a reload, and still read an older reference without it",(type)=>{
    const store=createMessagingConnectionsIntentStore(),viewerId=randomUUID(),operationId=randomUUID(),connectionId=randomUUID();
    /** @param startedAt - Dispatch instant to keep, or none as an older reference. @returns The pending test or verification of this case. */
    const intentStartedAt=(startedAt?:string):MessagingConnectionsPendingIntent=>type==="diagnose_messaging_connection"?{type,operationId,original:{connectionId,configurationVersion:2,expectedVersion:3,channel:"email"},...(startedAt?{startedAt}:{})}:{type,operationId,original:{connectionId,configurationVersion:2,diagnosticId:connectionId,channel:"email"},...(startedAt?{startedAt}:{})};
    const intent=intentStartedAt(new Date().toISOString()),legacy=intentStartedAt();
    expect(store.write(viewerId,"synthetic",intent)).toBe(true);expect(store.read(viewerId,"synthetic")).toEqual(intent);
    expect(store.write(viewerId,"synthetic",legacy)).toBe(true);expect(store.read(viewerId,"synthetic")).toEqual(legacy);
    expect(store.write(viewerId,"synthetic",intentStartedAt("ayer"))).toBe(false);expect(store.read(viewerId,"synthetic")).toEqual(legacy);
  });
  it("should empty a full test history down to its latest reference so another test fits, and keep an empty history empty",()=>{
    const store=createMessagingConnectionsIntentStore(),viewerId=randomUUID(),references=Array.from({length:MESSAGING_CONNECTION_HISTORY_LIMIT},(_,index)=>({operationId:randomUUID(),connectionId:randomUUID(),configurationVersion:index+1,channel:"email" as const}));
    expect(store.keepLatestDiagnostic(viewerId,"synthetic")).toBe(true);expect(store.diagnostics(viewerId,"synthetic")).toEqual([]);
    for(const reference of references)expect(store.writeDiagnostic(viewerId,"synthetic",reference)).toBe(true);
    const next={operationId:randomUUID(),connectionId:randomUUID(),configurationVersion:99,channel:"sms" as const};expect(store.writeDiagnostic(viewerId,"synthetic",next)).toBe(false);
    expect(store.keepLatestDiagnostic(viewerId,"synthetic")).toBe(true);expect(store.diagnostics(viewerId,"synthetic")).toEqual([references.at(-1)]);expect(store.diagnostic(viewerId,"synthetic")).toEqual(references.at(-1));
    expect(store.writeDiagnostic(viewerId,"synthetic",next)).toBe(true);expect(store.diagnostics(viewerId,"synthetic")).toEqual([references.at(-1),next]);expect(store.diagnostics(randomUUID(),"synthetic")).toEqual([]);
  });

});
