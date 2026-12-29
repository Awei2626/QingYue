import type { ConfigService } from "./storage";
type Group = {
  key: string;
  name: string;
  books: string[];
};
const table = "bookCollection";
export class CollectionUtil {
  constructor(private config: typeof ConfigService) {}
  getCollection(key): Group | null {
    return this.config.getObjectConfig(key, table, null);
  }
  getCollectionList(): Group[] {
    return Object.values(this.config.getAllObjectConfig(table));
  }
  getCollectionKeys() {
    return Object.keys(this.config.getAllObjectConfig(table));
  }
  isCollection(key) {
    return !!this.getCollection(key);
  }
  isDeletedKey(key) {
    return this.config.getAllListConfig('deletedBooks').includes(key);
  }
  isCollectionDeleted(key) {
    return this.isDeletedKey(key);
  }
  isCollectionNameExists(name, except = '') {
    return this.getCollectionList().some(g => g.key !== except && g.name === name && !this.isDeletedKey(g.key));
  }
  getActiveCollectionByBook(key) {
    return this.getCollectionList().find(g => g.books.includes(key) && !this.isDeletedKey(g.key)) || null;
  }
  getRecentBookKey(key) {
    return this.getActiveCollectionByBook(key)?.key || key;
  }
  isCollectionInShelf(g: Group) {
    return [g.key, ...g.books].some(key => this.config.getFromAllMapConfig(key, 'shelfList').length > 0);
  }
  getCollectionReadingStatus(g: Group) {
    const progress = g.books.map(key => Number(this.config.getObjectConfig(key, 'recordLocation', {}).percentage) || 0);
    return !progress.some(x => x > 0) ? 'unread' : progress.every(x => x >= 1) ? 'finished' : 'reading';
  }
  getCollectionAsBook({
    key,
    name
  }: Group) {
    return {
      key,
      name,
      format: 'COLLECTION',
      author: '',
      description: '',
      md5: '',
      cover: '',
      publisher: '',
      size: 0,
      page: 0,
      path: '',
      charset: '',
      published: '',
      modified: '',
      identifier: '',
      language: '',
      subject: '',
      rights: '',
      isbn: '',
      layout: ''
    };
  }
  private write(g: Group) {
    this.config.setObjectConfig(g.key, g, table);
  }
  createCollection(name, books: string[] = []) {
    let id = Date.now();
    while (this.isCollection(String(id))) id++;
    const key = String(id);
    this.write({
      key,
      name,
      books: []
    });
    this.addBooksToCollection(key, books);
    return this.getCollection(key)!;
  }
  updateCollection(key, name) {
    const g = this.getCollection(key);
    if (g) this.write({
      ...g,
      name
    });
  }
  dissolveCollection(key) {
    this.config.deleteObjectConfig(key, table);
    this.config.deleteFromAllMapConfig(key, 'shelfList');
    for (const n of ['recentBooks', 'topBooks', 'favoriteBooks', 'deletedBooks']) this.config.deleteListConfig(key, n);
  }
  removeBooksFromCollection(key, books) {
    const g = this.getCollection(key);
    if (g) this.write({
      ...g,
      books: g.books.filter(x => !books.includes(x))
    });
  }
  removeBooksFromAllCollections(books) {
    for (const g of this.getCollectionList()) if (g.books.some(x => books.includes(x))) this.removeBooksFromCollection(g.key, books);
  }
  addBooksToCollection(key, books: string[]) {
    const g = this.getCollection(key),
      movedFrom: string[] = [];
    if (!g) return {
      added: 0,
      movedFrom
    };
    const fresh = [...new Set(books)].filter(x => x !== key && !g.books.includes(x));
    for (const other of this.getCollectionList()) {
      if (other.key !== key && other.books.some(x => fresh.includes(x))) {
        this.removeBooksFromCollection(other.key, fresh);
        movedFrom.push(other.name);
      }
    }
    if (fresh.length) this.write({
      ...g,
      books: g.books.concat(fresh)
    });
    return {
      added: fresh.length,
      movedFrom
    };
  }
}
