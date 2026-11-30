// Cadastro e login. Não conhece Express nem SQL: recebe o repositório e a função de transação.
const bcrypt = require('bcrypt');
const Customer = require('../domain/Customer');
const { ConflictError, UnauthorizedError } = require('../errors');

const BCRYPT_COST = 10; // entre 10 e 12; mais alto deixa o login mais lento para o atacante e para nós
const LOGIN_FAILED = 'E-mail ou senha inválidos.';
// Hash de uma senha que ninguém usa: o login de e-mail inexistente gasta o mesmo tempo do bcrypt,
// para o tempo de resposta não revelar quais e-mails têm conta (PAG-44).
const DUMMY_HASH = bcrypt.hashSync('senha-que-ninguem-usa-no-estante-pix', BCRYPT_COST);
const UNIQUE_VIOLATION = '23505';

class AuthService {
  constructor({ users, transaction }) {
    this.users = users;
    this.transaction = transaction;
  }

  /** Cria users + customers na mesma transação: ou os dois, ou nenhum. */
  async register({ name, email, password }) {
    const passwordHash = await bcrypt.hash(password, BCRYPT_COST); // fora da transação
    try {
      const user = await this.transaction(async (db) => {
        const created = await this.users.create(db, { name, email, passwordHash });
        await this.users.addCustomerProfile(db, created.id);
        return created;
      });
      return new Customer(user);
    } catch (err) {
      if (err.code === UNIQUE_VIOLATION) {
        throw new ConflictError('Este e-mail já tem cadastro. Entre na sua conta.', 'email_taken');
      }
      throw err;
    }
  }

  /** Confere e-mail e senha. Qualquer falha devolve a mesma mensagem (PAG-44). */
  async authenticate({ email, password }) {
    const row = await this.users.findForLogin(email);
    const passwordOk = await bcrypt.compare(password, row?.password_hash ?? DUMMY_HASH);
    if (!row || !passwordOk || row.status !== 'active') {
      throw new UnauthorizedError(LOGIN_FAILED);
    }
    await this.users.touchLastLogin(row.id);
    return new Customer(row); // o hash não vai para o objeto
  }
}

module.exports = AuthService;
module.exports.LOGIN_FAILED = LOGIN_FAILED;
