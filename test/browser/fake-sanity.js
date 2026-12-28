/** What the field asks of the Studio, without a Studio: it records what is uploaded and written. */
import {toString} from '@sanity/util/paths'

export const uploads = []
export const writes = []
const transaction = {
  createIfNotExists: () => transaction,
  patch: (id, build) => (build({set: (value) => writes.push({id, value})}), transaction),
  commit: async () => {},
}
const client = {
  assets: {
    upload: async (kind, blob, {filename}) => {
      uploads.push({_id: `${kind}-${uploads.length}`, url: URL.createObjectURL(blob), size: blob.size, filename})
      return uploads.at(-1)
    },
  },
  fetch: async (_query, {ids}) => uploads.filter(({_id}) => ids.includes(_id)),
  getDocument: async () => undefined,
  transaction: () => transaction,
}
export const useClient = () => client
export const useFormValue = ([name]) => ({_id: 'versions.rSummer.abc', _type: 'series'})[name]
export const useSchema = () => ({get: () => ({})})
export const pathToString = toString
export const unset = () => ({type: 'unset'})
