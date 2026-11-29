// [local patch] Compute environments as Ocean Node 4.2.0 returns them
// (GET https://cliox-node.ldas.jp/api/services/computeEnvironments, 2026-11-28).
// Two free environments (`free` set, `fees` null) and one paid in JPYC (`fees` set, `free` null).
// Allow-list addresses are left out; nothing here reads them.
const resources = [
  {
    id: 'cpu',
    type: 'cpu',
    kind: 'fungible',
    total: 2,
    max: 2,
    min: 1,
    inUse: 0
  },
  {
    id: 'ram',
    type: 'ram',
    kind: 'fungible',
    total: 2,
    max: 2,
    min: 1,
    inUse: 0
  },
  {
    id: 'disk',
    type: 'disk',
    kind: 'fungible',
    total: 20,
    max: 10,
    min: 1,
    inUse: 0
  }
]
const free = {
  access: { addresses: [], accessLists: [] },
  minJobDuration: 10,
  maxJobDuration: 600,
  maxJobs: 3,
  resources
}
const common = {
  consumerAddress: '0x8937149121566d44e8f0a321397B1baa114033f6',
  minJobDuration: 60,
  maxJobDuration: 900,
  resources
}

export const JPYC = '0xE7C3D8C9a439feDe00D2600032D5dB0Be71C3c29'
export const SEPOLIA = 11155111

export const freeEnv: any = {
  ...common,
  id: '0xff10-0x8505',
  description:
    'mdx (University of Tokyo, Kashiwa, Japan) mdx-kashiwa / CPU only',
  fees: null,
  free
}
export const placeBEnv: any = {
  ...common,
  id: '0xff10-0xfa68',
  description: 'Provisional place B / CPU only',
  fees: null,
  free: { ...free, maxJobs: 1 }
}
export const paidEnv: any = {
  ...common,
  id: '0xff10-0x68fc',
  description:
    'mdx (University of Tokyo, Kashiwa, Japan) mdx-kashiwa / paid in JPYC (test token, provisional price) / CPU only',
  fees: {
    [String(SEPOLIA)]: [
      {
        feeToken: JPYC,
        prices: [
          { id: 'cpu', price: 1 },
          { id: 'ram', price: 0 },
          { id: 'disk', price: 0 }
        ]
      }
    ]
  },
  free: null
}

export const computeEnvsNode42 = [freeEnv, placeBEnv, paidEnv]
